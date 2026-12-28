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

const footer = "Cet e-mail concerne votre compte Boutica. Si vous n'êtes pas à l'origine de cette action, vous pouvez ignorer ce message.";
const copy: Record<TransactionalEmailTemplate, Omit<TransactionalEmailContext, 'recipientName' | 'actionUrl' | 'year'>> = {
  welcome: { preheader: 'Bienvenue sur Boutica.', title: 'Bienvenue sur Boutica', intro: 'Votre espace de gestion est prêt. Vous pouvez maintenant organiser votre activité depuis Boutica.', detail: 'Nous vous souhaitons une excellente prise en main.', actionLabel: 'Ouvrir Boutica', footer },
  'email-verification': { preheader: 'Confirmez votre adresse e-mail.', title: 'Confirmez votre adresse e-mail', intro: 'Une confirmation de votre adresse e-mail est nécessaire pour sécuriser votre compte.', detail: 'Ce lien de confirmation est personnel et ne doit pas être partagé.', actionLabel: 'Confirmer mon adresse', footer },
  'password-reset': { preheader: 'Réinitialisez votre mot de passe Boutica.', title: 'Réinitialisation du mot de passe', intro: 'Une demande de réinitialisation du mot de passe de votre compte Boutica a été effectuée.', detail: 'Ce lien est à usage unique et reste valide pendant une heure. Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail : votre mot de passe actuel reste inchangé.', actionLabel: 'Réinitialiser mon mot de passe', footer },
  'business-invitation': { preheader: 'Vous avez reçu une invitation sur Boutica.', title: 'Invitation à rejoindre une entreprise', intro: 'Vous avez été invité à collaborer sur Boutica.', detail: 'Vérifiez les informations de l’invitation avant de l’accepter.', actionLabel: 'Consulter l’invitation', footer },
  'security-alert': { preheader: 'Une activité importante a été détectée sur votre compte.', title: 'Alerte de sécurité', intro: 'Une modification liée à la sécurité de votre compte Boutica a été détectée.', detail: 'Si vous n’êtes pas à l’origine de cette action, sécurisez votre compte immédiatement.', actionLabel: 'Accéder à mon compte', footer },
  'new-device': { preheader: 'Une connexion depuis un nouvel appareil a été détectée.', title: 'Nouvel appareil détecté', intro: 'Une connexion à votre compte Boutica depuis un nouvel appareil a été détectée.', detail: 'Si cette connexion ne vous appartient pas, modifiez votre mot de passe et vérifiez vos sessions.', actionLabel: 'Vérifier mon compte', footer },
  'sale-confirmation': { preheader: 'Une vente a été enregistrée dans Boutica.', title: 'Confirmation de vente', intro: 'Une vente vient d’être enregistrée dans votre espace Boutica.', detail: 'Retrouvez les informations détaillées de cette opération dans votre historique des ventes.', actionLabel: 'Voir les ventes', footer },
  'low-stock': { preheader: 'Un article approche du seuil de stock faible.', title: 'Alerte de stock faible', intro: 'Un ou plusieurs articles approchent de leur seuil de stock minimum.', detail: 'Consultez votre inventaire afin d’anticiper le réapprovisionnement.', actionLabel: 'Consulter le stock', footer },
  'out-of-stock': { preheader: 'Un article est en rupture de stock.', title: 'Rupture de stock', intro: 'Un ou plusieurs articles sont actuellement en rupture de stock.', detail: 'Consultez votre inventaire pour organiser le réapprovisionnement.', actionLabel: 'Consulter le stock', footer },
  'subscription-expiry': { preheader: 'Votre abonnement Boutica arrive à échéance.', title: 'Votre abonnement arrive à échéance', intro: 'Votre période d’abonnement Boutica arrive prochainement à son terme.', detail: 'Consultez votre espace de gestion pour vérifier votre échéance et les options disponibles.', actionLabel: 'Gérer mon abonnement', footer },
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
<mj-text padding-top="12px">Bonjour {{recipientName}},</mj-text>
<mj-text>{{intro}}</mj-text><mj-text>{{detail}}</mj-text>
{{#if actionUrl}}<mj-button href="{{actionUrl}}" background-color="#2457d6" border-radius="7px" font-size="14px" font-weight="700" padding="18px 0">{{actionLabel}}</mj-button>
<mj-text color="#64748b" font-size="12px">Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :<br/>{{actionUrl}}</mj-text>{{/if}}
<mj-divider border-color="#e8edf3" padding="18px 0"/><mj-text color="#64748b" font-size="12px">{{footer}}</mj-text>
</mj-column></mj-section>
<mj-section padding="12px 16px 28px"><mj-column><mj-text align="center" color="#94a3b8" font-size="11px">© {{year}} Boutica. Tous droits réservés.</mj-text></mj-column></mj-section>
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
