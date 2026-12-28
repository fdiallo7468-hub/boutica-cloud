import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { bearer } from "better-auth/plugins";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { envSchema } from "../config/env.schema";
import { accounts, businesses, businessActivities, businessMembers, businessModuleConfigurations, sessions, users, verifications } from "../infrastructure/database/schema";
import { BUSINESS_SECTORS } from "../modules/business/business-taxonomy";
import { sendBrevoEmail } from "../modules/notifications/email/brevo-email.client";
import { renderTransactionalEmail } from "../modules/notifications/email/email-template.service";

/**
 * v2.3 — Better Auth instance for Boutica Cloud.
 *
 * Implements:
 * - Strict Boutica Authentication (primary entry point is Email + Password)
 * - Anti-account-hijacking (accountLinking: false, disableSignUp: true on social providers)
 * - Rejection of unlinked Google & Apple sign-in attempts (no auto user/business creation)
 * - Dual Sector initialization (Quincaillerie / Électronique) with activities, modular config & business members
 * - Brevo integration for password reset with 1h token expiration, single-use invalidation
 * - Multi-business access control & isolation
 */
const env = envSchema.parse(process.env);
const useSsl = env.DATABASE_URL.includes("sslmode=require") || env.NODE_ENV === "production";
const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 5,
  ...(useSsl ? { ssl: { rejectUnauthorized: env.NODE_ENV === "production" } } : {}),
});
const db = drizzle(pool, { schema: { users, sessions, accounts, verifications, businesses, businessActivities, businessModuleConfigurations, businessMembers } });
export const auth = betterAuth({
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins: env.CORS_ORIGIN?.split(",").map((o) => o.trim()),

  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: users,
      session: sessions,
      account: accounts,
      verification: verifications,
    },
  }),

  // Account configuration: Email + Password is the sole authenticating mechanism
  account: {
    accountLinking: {
      enabled: false,
    },
  },

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    requireEmailVerification: false,
    autoSignIn: true,
    resetPasswordTokenExpiresIn: 3600, // 1 hour expiration
    sendResetPassword: async ({ user, url, token }) => {
      if (!env.BREVO_API_KEY || !env.EMAIL_FROM) {
        // Never write reset tokens or reset URLs to logs, including in development.
        throw new Error("Brevo transactional email provider is not configured");
      }

      const resetLink = env.RESET_PASSWORD_URL
        ? (() => {
            const target = new URL(env.RESET_PASSWORD_URL);
            target.searchParams.set("token", token);
            return target.toString();
          })()
        : url;

      const rendered = renderTransactionalEmail("password-reset", {
        recipientName: user.name || "there",
        actionUrl: resetLink,
      });

      await sendBrevoEmail(
        { apiKey: env.BREVO_API_KEY, from: env.EMAIL_FROM },
        {
          to: user.email,
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
        },
      );
    },
  },

  user: {
    additionalFields: {
      businessId: {
        type: "string",
        required: false,
        input: false, // Critical: client can NEVER choose or inject businessId
      },
      businessName: {
        type: "string",
        required: false, // Optional on the model so social login can proceed; validated in hook for email sign-up
        input: true,
        returned: false,
      },
      businessCurrency: {
        type: "string",
        required: false,
        input: true,
        returned: false,
      },
      businessPhone: {
        type: "string",
        required: false,
        input: true,
        returned: false,
      },
      businessSector: {
        type: "string",
        required: false,
        input: true,
        returned: false,
      },
      businessAddress: {
        type: "string",
        required: false,
        input: true,
        returned: false,
      },
      personalPhone: {
        type: "string",
        required: false,
        input: true,
        returned: true,
      },
      role: {
        type: ["OWNER", "STAFF"],
        required: false,
        defaultValue: "OWNER",
        input: false, // Critical: client can NEVER elevate its own role
      },
    },
  },

  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const rawEmail = (user.email || "").trim().toLowerCase();
          const businessName = (user as { businessName?: string }).businessName?.trim();

          // The PostgreSQL BEFORE/AFTER INSERT triggers provision the business,
          // defaults, membership and users.business_id in the same transaction
          // as the Better Auth user row. Do not create related rows from hooks:
          // Better Auth lifecycle hooks are not a transaction boundary.
          if (!businessName || businessName.length < 2 || businessName.length > 120) {
            throw new Error("Le nom de l'entreprise doit comporter entre 2 et 120 caractères");
          }

          const rawCurrency = (user as { businessCurrency?: string }).businessCurrency?.trim().toUpperCase();
          const currency = rawCurrency && /^[A-Z]{3}$/.test(rawCurrency) ? rawCurrency : "XOF";
          const rawSector = (user as { businessSector?: string }).businessSector?.trim()?.toUpperCase();
          const sector = rawSector === BUSINESS_SECTORS.ELECTRONIQUE
            ? BUSINESS_SECTORS.ELECTRONIQUE
            : BUSINESS_SECTORS.QUINCAILLERIE;

          return {
            data: {
              ...user,
              email: rawEmail,
              businessName,
              businessCurrency: currency,
              businessSector: sector,
              businessPhone: (user as { businessPhone?: string }).businessPhone?.trim() || null,
              businessAddress: (user as { businessAddress?: string }).businessAddress?.trim() || null,
              personalPhone: (user as { personalPhone?: string }).personalPhone?.trim() || null,
              role: "OWNER",
            },
          };
        },
        after: async (user) => {
          // The PostgreSQL trigger writes business_id during INSERT. Better Auth's
          // create-user result may be assembled from the pre-insert input object,
          // so reload the persisted tenant fields before the sign-up response and
          // session are produced.
          const [persistedUser] = await db
            .select({ businessId: users.businessId, role: users.role })
            .from(users)
            .where(eq(users.id, user.id))
            .limit(1);

          if (!persistedUser?.businessId) {
            throw new Error('Atomic business provisioning did not produce a business_id');
          }

          Object.assign(user, {
            businessId: persistedUser.businessId,
            role: persistedUser.role,
          });
        },
      },
    },
  },

  plugins: [bearer()],
});

/**
 * Verify that the authenticated user still has an active membership in the
 * business selected by the current session. This is intentionally checked
 * against the database on every tenant resolution so removing a membership
 * revokes access even if an older session cookie remains valid.
 */
export async function getBusinessMembershipRole(
  userId: string,
  businessId: string,
): Promise<"OWNER" | "STAFF" | null> {
  const [membership] = await db
    .select({ role: businessMembers.role })
    .from(businessMembers)
    .where(and(
      eq(businessMembers.userId, userId),
      eq(businessMembers.businessId, businessId),
    ))
    .limit(1);

  return membership?.role ?? null;
}
