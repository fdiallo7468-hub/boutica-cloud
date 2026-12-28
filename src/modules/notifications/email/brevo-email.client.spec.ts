import { sendBrevoEmail } from './brevo-email.client';

describe('sendBrevoEmail', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = originalFetch; jest.restoreAllMocks(); });

  it('calls the Brevo v3 transactional endpoint with a verified sender identity', async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 201, json: async () => ({ messageId: 'brevo-message-123' }) });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const result = await sendBrevoEmail(
      { apiKey: 'test-api-key', from: 'Boutica <verified@example.com>' },
      { to: 'recipient@example.com', subject: 'Welcome', html: '<p>Hello</p>', text: 'Hello' },
    );
    expect(result.messageId).toBe('brevo-message-123');
    expect(fetchMock).toHaveBeenCalledWith('https://api.brevo.com/v3/smtp/email', expect.objectContaining({
      method: 'POST', headers: expect.objectContaining({ 'api-key': 'test-api-key' }),
    }));
    const request = fetchMock.mock.calls[0][1] as RequestInit;
    expect(JSON.parse(String(request.body))).toMatchObject({
      sender: { name: 'Boutica', email: 'verified@example.com' },
      to: [{ email: 'recipient@example.com' }], textContent: 'Hello',
    });
  });

  it('rejects a malformed sender before making a request', async () => {
    const fetchMock = jest.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    await expect(sendBrevoEmail(
      { apiKey: 'test-api-key', from: 'Boutica sender' },
      { to: 'recipient@example.com', subject: 'Test', html: '', text: '' },
    )).rejects.toThrow('EMAIL_FROM');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('surfaces HTTP errors without exposing provider response bodies', async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: false, status: 401 });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    await expect(sendBrevoEmail(
      { apiKey: 'test-api-key', from: 'Boutica <verified@example.com>' },
      { to: 'recipient@example.com', subject: 'Test', html: '', text: '' },
    )).rejects.toThrow('HTTP 401');
  });
});
