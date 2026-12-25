import { ForbiddenException } from '@nestjs/common';
import { SyncService } from './sync.service';

describe('SyncService device authorization', () => {
  it('rejects offline pushes from devices not registered to the current user and business', async () => {
    const limit = jest.fn().mockResolvedValue([]);
    const where = jest.fn().mockReturnValue({ limit });
    const from = jest.fn().mockReturnValue({ where });
    const select = jest.fn().mockReturnValue({ from });
    const db = { db: { select } };
    const service = new SyncService(db as any, {} as any, {} as any);

    await expect(
      service.pushOfflineOperations(
        { userId: 'user-1', businessId: 'business-1', role: 'OWNER' },
        { deviceId: 'device-1', operations: [] } as any,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(select).toHaveBeenCalledTimes(1);
    expect(limit).toHaveBeenCalledWith(1);
  });
});
