import { NovuClientService } from './novu-client.service';

describe('NovuClientService', () => {
  it('does not report a simulated delivery when Novu is not configured', async () => {
    const config = {
      get: jest.fn().mockReturnValue(undefined),
    };

    const service = new NovuClientService(config as any);
    const result = await service.triggerWorkflow(
      'sale-completed' as any,
      'user-1',
      { saleId: 'sale-1' },
      'sale-completed-sale-1',
    );

    expect(result.success).toBe(false);
    expect(result.error).toContain('not configured');
    expect(service.isReady).toBe(false);
  });
});
