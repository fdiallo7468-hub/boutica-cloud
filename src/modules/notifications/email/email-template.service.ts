import Handlebars from 'handlebars';
import mjml2html from 'mjml';

export type TransactionalEmailTemplate =
  | 'welcome' | 'email-verification' | 'password-reset' | 'business-invitation'
  | 'security-alert' | 'new-device' | 'sale-confirmation' | 'low-stock'
  | 'out-of-stock' | 'subscription-expiry';

export interface TransactionalEmailContext {
  recipientName: string;
  preheader: string;
  title: string;
  intro: string;
  detail: string;
  actionLabel: string;
  actionUrl: string;
  footer: string;
  year: string;
}
export type TransactionalEmailInput = Partial<Omit<TransactionalEmailContext, 'year'>>;

const footer = "This email relates to your Boutica account. If you did not initiate this action, you can safely ignore this message.";
const copy: Record<TransactionalEmailTemplate, Omit<TransactionalEmailContext, 'recipientName' | 'actionUrl' | 'year'>> = {
  welcome: { preheader: 'Welcome to Boutica.', title: 'Welcome to Boutica', intro: 'Your workspace is ready. You can now manage your business with Boutica.', detail: 'We hope you enjoy getting started.', actionLabel: 'Ouvrir Boutica', footer },
  'email-verification': { preheader: 'Verify your email address.', title: 'Verify your email address', intro: 'Please confirm your email address to help secure your account.', detail: 'This verification link is personal and should not be shared.', actionLabel: 'Confirmer mon adresse', footer },
  'password-reset': { preheader: 'Reset your Boutica password.', title: 'Reset your password', intro: 'A request was made to reset the password for your Boutica account.', detail: 'This single-use link is valid for one hour. If you did not request a password reset, ignore this email. Your current password will remain unchanged.', actionLabel: 'Reset my password', footer },
  'business-invitation': { preheader: 'You have received a Boutica invitation.', title: 'Invitation to join a business', intro: 'You have been invited to collaborate on Boutica.', detail: 'Review the invitation details before accepting.', actionLabel: 'Review invitation', footer },
  'security-alert': { preheader: 'Important activity was detected on your account.', title: 'Security alert', intro: 'A security-related change to your Boutica account was detected.', detail: 'If you did not initiate this action, secure your account immediately.', actionLabel: 'Open my account', footer },
  'new-device': { preheader: 'A sign-in from a new device was detected.', title: 'New device detected', intro: 'A sign-in to your Boutica account from a new device was detected.', detail: 'If this was not you, change your password and review your active sessions.', actionLabel: 'Review my account', footer },
  'sale-confirmation': { preheader: 'A sale was recorded in Boutica.', title: 'Sale confirmation', intro: 'A new sale has been recorded in your Boutica workspace.', detail: 'View the full transaction details in your sales history.', actionLabel: 'View sales', footer },
  'low-stock': { preheader: 'An item is approaching its low-stock threshold.', title: 'Low-stock alert', intro: 'One or more items are approaching their minimum stock level.', detail: 'Review your inventory to plan a restock.', actionLabel: 'View inventory', footer },
  'out-of-stock': { preheader: 'An item is out of stock.', title: 'Out of stock', intro: 'One or more items are currently out of stock.', detail: 'Review your inventory to arrange a restock.', actionLabel: 'View inventory', footer },
  'subscription-expiry': { preheader: 'Your Boutica subscription is nearing its end date.', title: 'Your subscription is nearing its end date', intro: 'Your Boutica subscription period will end soon.', detail: 'Visit your workspace to review your renewal date and available options.', actionLabel: 'Manage subscription', footer },
};

const layout = `
<mjml><mj-head><mj-title>{{title}}</mj-title><mj-preview>{{preheader}}</mj-preview>
<mj-attributes><mj-all font-family="Arial, Helvetica, sans-serif"/><mj-text color="#334155" font-size="15px" line-height="1.7"/></mj-attributes>
<mj-style inline="inline">a { text-decoration: none; }</mj-style></mj-head>
<mj-body background-color="#f3f5f8">
<mj-section padding="28px 16px 12px"><mj-column>
<!-- Emplacement réservé au logo officiel Boutica ; aucun visuel provisoire n'est injecté. -->
<mj-text align="center" color="#172033" font-size="23px" font-weight="700">Boutica</mj-text>
</mj-column></mj-section>
<mj-section background-color="#ffffff" border-radius="12px" padding="28px 24px"><mj-column>
<mj-text color="#64748b" font-size="12px" padding-bottom="8px">{{preheader}}</mj-text>
<mj-text color="#172033" font-size="23px" font-weight="700" line-height="1.3">{{title}}</mj-text>
<mj-text padding-top="12px">Hello {{recipientName}},</mj-text>
<mj-text>{{intro}}</mj-text><mj-text>{{detail}}</mj-text>
{{#if actionUrl}}<mj-button href="{{actionUrl}}" background-color="#2457d6" border-radius="7px" font-size="14px" font-weight="700" padding="18px 0">{{actionLabel}}</mj-button>
<mj-text color="#64748b" font-size="12px">If the button does not work, copy this link into your browser:<br/>{{actionUrl}}</mj-text>{{/if}}
<mj-divider border-color="#e8edf3" padding="18px 0"/><mj-text color="#64748b" font-size="12px">{{footer}}</mj-text>
</mj-column></mj-section>
<mj-section padding="12px 16px 28px"><mj-column><mj-text align="center" color="#94a3b8" font-size="11px">© {{year}} Boutica. All rights reserved.</mj-text></mj-column></mj-section>
</mj-body></mjml>`;

export function renderTransactionalEmail(template: TransactionalEmailTemplate, input: TransactionalEmailInput = {}): { html: string; text: string; subject: string } {
  const actionUrl = input.actionUrl?.trim() ?? '';
  if (actionUrl) {
    let parsed: URL;
    try { parsed = new URL(actionUrl); } catch { throw new Error('Transactional email actionUrl must be an absolute HTTP(S) URL'); }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error('Transactional email actionUrl must use HTTP or HTTPS');
  }
  const context: TransactionalEmailContext = {
    ...copy[template], ...input,
    recipientName: input.recipientName?.trim() || 'there',
    actionUrl,
    year: String(new Date().getFullYear()),
  };
  const source = Handlebars.compile(layout, { strict: true })(context);
  const result = mjml2html(source, { validationLevel: 'strict' });
  if (result.errors.length) throw new Error(`Transactional email template compilation failed: ${result.errors.map((error) => error.message).join('; ')}`);
  const text = [context.title, '', `Hello ${context.recipientName},`, '', context.intro, context.detail, actionUrl ? `${context.actionLabel}: ${actionUrl}` : '', '', context.footer, '', `© ${context.year} Boutica.`].filter(Boolean).join('\n');
  return { html: result.html, text, subject: context.title };
}
