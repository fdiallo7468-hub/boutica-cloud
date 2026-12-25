import { NotFoundException } from '@nestjs/common';
import { BusinessService } from './business.service';

describe('BusinessService device serial tenant isolation', () => {
  it('rejects a serial registration when the variant does not belong to the active business', async () => {
    const limit = jest.fn().mockResolvedValue([]);
    const where = jest.fn().mockReturnValue({ limit });
    const innerJoin = jest.fn().mockReturnValue({ where });
    const from = jest.fn().mockReturnValue({ innerJoin });
    const select = jest.fn().mockReturnValue({ from });
    const insert = jest.fn();
    const service = new BusinessService({ db: { select, insert } } as any);

    await expect(
      service.registerDeviceSerial('business-1', {
        variantId: 'variant-from-another-business',
        serialNumber: 'SERIAL-001',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(insert).not.toHaveBeenCalled();
  });
});
