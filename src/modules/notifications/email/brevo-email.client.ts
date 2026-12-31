export interface BrevoEmailConfiguration { apiKey: string; from: string; }
export interface TransactionalEmailMessage { to: string; subject: string; html: string; text: string; }
interface BrevoEmailResponse { messageId?: string; }

function parseSender(value: string): { name: string; email: string } {
  const trimmed = value.trim();
  const namedAddress = trimmed.match(/^(.*?)\s*<([^<>]+)>$/);
  const name = namedAddress?.[1]?.trim().replace(/^["']|["']$/g, '') || 'Boutica';
  const email = namedAddress?.[2]?.trim() || trimmed;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('EMAIL_FROM must contain a valid sender email address');
  return { name, email };
}

export async function sendBrevoEmail(configuration: BrevoEmailConfiguration, message: TransactionalEmailMessage): Promise<{ messageId?: string }> {
  const apiKey = configuration.apiKey.trim();
  if (!apiKey) throw new Error('BREVO_API_KEY is not configured');
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { accept: 'application/json', 'api-key': apiKey, 'content-type': 'application/json' },
    signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({
      sender: parseSender(configuration.from),
      to: [{ email: message.to }],
      subject: message.subject,
      htmlContent: message.html,
      textContent: message.text,
    }),
  });
  if (!response.ok) throw new Error(`Brevo transactional email request failed (HTTP ${response.status})`);
  const result = await response.json() as BrevoEmailResponse;
  return result.messageId ? { messageId: result.messageId } : {};
}
