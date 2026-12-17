import { Injectable } from '@nestjs/common';
import type { CertificatePdfRegenerateResult } from '@onlinedars/shared';
import { CertificatePdfQueue } from '../../jobs/certificate-pdf.queue';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

export interface AdminActionMeta {
  actorId: string;
  ip: string | null;
  userAgent: string | null;
}

/**
 * Renders the PDF of every issued (not revoked) certificate again, e.g. after the certificate
 * background changed. Each one keeps its number, name, course title and issue date; the current
 * template, background and course hours are used. The old PDF stays downloadable until the new one
 * replaces it (same storage key). Audited.
 */
@Injectable()
export class CertificateRegenerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: CertificatePdfQueue,
    private readonly audit: AuditService,
  ) {}

  async regenerateAll(meta: AdminActionMeta): Promise<CertificatePdfRegenerateResult> {
    const certs = await this.prisma.certificate.findMany({
      where: { revokedAt: null },
      select: { id: true },
      orderBy: { issuedAt: 'asc' },
    });
    await this.audit.log({
      actorId: meta.actorId,
      action: 'CERTIFICATE_PDFS_REGENERATED',
      entityType: 'Certificate',
      entityId: 'all',
      after: { queued: certs.length },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    for (const c of certs) await this.queue.enqueue(c.id, { force: true });
    return { queued: certs.length };
  }
}
