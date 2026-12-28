import { renderTransactionalEmail } from './email-template.service';

describe('renderTransactionalEmail', () => {
  it('renders a password-reset email and plain-text alternative', () => {
    const email = renderTransactionalEmail('password-reset', { recipientName: 'Awa', actionUrl: 'https://app.example.com/reset?token=abc123' });
    expect(email.subject).toBe('Réinitialisation du mot de passe');
    expect(email.html).toContain('Boutica');
    expect(email.html).toContain('Awa');
    expect(email.html).toContain('https://app.example.com/reset?token&#x3D;abc123');
    expect(email.text).toContain('https://app.example.com/reset?token=abc123');
  });

  it('rejects non-HTTP action URLs', () => {
    expect(() => renderTransactionalEmail('business-invitation', { actionUrl: 'javascript:alert(1)' })).toThrow('must use HTTP or HTTPS');
  });

  it('renders the catalogue without embedding an unapproved logo asset', () => {
    const email = renderTransactionalEmail('welcome');
    expect(email.html).toContain('Boutica');
    expect(email.html).not.toContain('data:image');
    expect(email.text).toContain('Bienvenue sur Boutica');
  });
});
