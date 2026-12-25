import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { isIP } from 'node:net';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema';

@Injectable()
export class ArcjetService implements OnModuleInit {
  private readonly logger = new Logger(ArcjetService.name);
  private aj: any = null;
  private isEnabled = false;

  constructor(private readonly config: ConfigService<Env, true>) {}

  async onModuleInit() {
    const key = this.config.get('ARCJET_KEY', { infer: true });
    const isProduction = this.config.get('NODE_ENV', { infer: true }) === 'production';
    if (!key || !key.trim()) {
      if (isProduction) {
        throw new Error('ARCJET_KEY is required in production; Arcjet protection cannot be disabled.');
      }
      this.logger.warn('ARCJET_KEY is not configured; Arcjet is disabled in this non-production environment.');
      return;
    }

    if (key && key.trim()) {
      try {
        // @arcjet/node is ESM-only while this application compiles to CommonJS.
        // Keep native import() untransformed by TypeScript; a static import here
        // would be emitted as require() and can fail during application startup.
        const { default: arcjet, shield, detectBot, slidingWindow } =
          await (eval('import("@arcjet/node")') as Promise<any>);
        this.aj = arcjet({
          key: key.trim(),
          characteristics: ['ip.src'],
          rules: [
            shield({ mode: 'LIVE' }),
            detectBot({
              mode: 'LIVE',
              allow: ['CATEGORY:SEARCH_ENGINE', 'CATEGORY:MONITOR'],
            }),
            slidingWindow({
              mode: 'LIVE',
              interval: '1m',
              max: 120,
            }),
          ],
        });
        this.isEnabled = true;
        this.logger.log('Arcjet Security activé avec succès en mode LIVE');
      } catch (err: any) {
        this.logger.error(`Arcjet initialization failed: ${err instanceof Error ? err.message : 'unknown error'}`);
        if (isProduction) {
          throw new Error('Arcjet initialization failed in production; refusing to start without protection.');
        }
      }
    }
  }

  get enabled(): boolean {
    return this.isEnabled;
  }

  get production(): boolean {
    return this.config.get('NODE_ENV', { infer: true }) === 'production';
  }

  async protect(req: any) {
    if (!this.isEnabled || !this.aj) {
      if (this.production) {
        throw new Error('Arcjet protection is unavailable in production');
      }
      return {
        isDenied: () => false,
        isErrored: () => false,
        reason: null,
      };
    }
    // Render terminates the public connection at its trusted edge proxy. Express
    // resolves req.ip using the single trusted proxy configured in main.ts.
    // Pass that resolved address explicitly so Arcjet does not have to infer
    // it again from headers that may be absent or normalized by the platform.
    const resolvedIp = typeof req?.ip === 'string' ? req.ip.trim() : '';
    const ipSrc = isIP(resolvedIp) ? resolvedIp : undefined;

    if (!ipSrc) {
      this.logger.warn(
        `Arcjet could not resolve a trusted client IP (req.ip present: ${Boolean(resolvedIp)}; socket address present: ${Boolean(req?.socket?.remoteAddress)}).`,
      );
    }

    return this.aj.protect(req, ipSrc ? { ipSrc } : undefined);
  }
}
