# Boutica transactional email

Boutica sends transactional authentication email through the Brevo REST API: `POST https://api.brevo.com/v3/smtp/email`. The backend uses the API key; no SMTP credentials or provider key are exposed to clients.

## Runtime configuration

Configure these variables in the backend runtime (Render), never in the web or mobile application:

- `BREVO_API_KEY`: private Brevo API key.
- `EMAIL_FROM`: verified sender identity, for example `Boutica <notifications@your-verified-domain.example>`.
- `RESET_PASSWORD_URL`: optional absolute URL of the frontend password-reset page. When absent, Better Auth's generated reset URL is used.

The sender identity must be verified in Brevo before production sending. Domain authentication (SPF/DKIM) is strongly recommended for deliverability. A custom domain is not a prerequisite for integrating the API, but the sender address must satisfy Brevo's sender-verification requirements.

## Architecture

- `email-template.service.ts` owns the MJML layout, Handlebars interpolation, HTML rendering and plain-text alternative.
- `brevo-email.client.ts` owns the Brevo HTTP boundary and provider error handling.
- Better Auth's existing password-reset callback uses the shared renderer and Brevo client.
- The PostgreSQL Outbox and Novu worker remain responsible for business notifications (sales and inventory). They are not repurposed for authentication email because their event schema and recipient semantics are tenant-scoped.
- The template catalogue includes welcome, email verification, password reset, business invitation, security, new-device, sale, inventory and subscription messages. Only password reset is wired to a live application lifecycle today; the other templates require their corresponding domain workflows before activation.

## Brand and reliability

The shared layout uses the Boutica wordmark as text and reserves the logo position for the official asset. No substitute logo or unapproved artwork is embedded. Customer-facing copy uses the brand name **Boutica** only.

API keys remain backend-only, provider response bodies are not copied into application errors, action links must be absolute HTTP(S) URLs, requests time out after 10 seconds, and authentication reset tokens are never logged.
