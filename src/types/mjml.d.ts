declare module 'mjml' {
  export interface MJMLValidationError {
    line?: number;
    message: string;
    tagName?: string;
    formattedMessage?: string;
  }

  export interface MJMLOptions {
    validationLevel?: 'strict' | 'soft' | 'skip';
    minify?: boolean;
    keepComments?: boolean;
    beautify?: boolean;
    [key: string]: unknown;
  }

  export interface MJMLParseResults {
    html: string;
    errors: MJMLValidationError[];
  }

  function mjml2html(mjml: string, options?: MJMLOptions): MJMLParseResults;

  export default mjml2html;
}
