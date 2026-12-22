import { describe, expect, it, vi } from 'vitest';
import type { CertificatePdfQueue } from '../../jobs/certificate-pdf.queue';
import type { PrismaService } from '../../prisma/prisma.service';
import type { AuditService } from '../audit/audit.service';
import { CertificateRegenerationService } from './certificate-regeneration.service';

describe('CertificateRegenerationService', () => {
  it('forces a new PDF for every certificate that is not revoked, and audits it', async () => {
    const findMany = vi.fn(async () => [{ id: 'c1' }, { id: 'c2' }]);
    const prisma = { certificate: { findMany } } as unknown as PrismaService;
    const enqueue = vi.fn(async () => undefined);
    const log = vi.fn(async () => undefined);
    const service = new CertificateRegenerationService(
      prisma,
      { enqueue } as unknown as CertificatePdfQueue,
      { log } as unknown as AuditService,
    );
    const res = await service.regenerateAll({ actorId: 'admin1', ip: '1.2.3.4', userAgent: 'ua' });
    expect(res).toEqual({ queued: 2 });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { revokedAt: null } }));
    expect(enqueue.mock.calls).toEqual([
      ['c1', { force: true }],
      ['c2', { force: true }],
    ]);
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: 'admin1',
        action: 'CERTIFICATE_PDFS_REGENERATED',
        after: { queued: 2 },
      }),
    );
  });
});
