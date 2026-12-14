import { Injectable } from '@nestjs/common';
import {
  buildCertificateHtml,
  type CertificateLayout,
  type CertificateTemplateInput,
  type CertificateTemplateItem,
  type CertificateTemplatePreviewInput,
  ErrorCode,
  type Paginated,
  type PaginationQuery,
} from '@onlinedars/shared';
import { Prisma } from '@prisma/client';
import { AppException } from '../../common/errors/app.exception';
import { AppConfig } from '../../config/app-config';
import { PrismaService } from '../../prisma/prisma.service';
import { verifyUrlFor } from './certificate-pdf.service';
import { builtinCertificateBackground } from '../../templates/certificate/default-template';
import { qrCodeDataUri } from './qr-code';
import { renderCertificateHtml, SAMPLE_TEMPLATE_DATA } from './template-render';

const select = {
  id: true,
  name: true,
  html: true,
  layout: true,
  backgroundImageUrl: true,
  isDefault: true,
  createdAt: true,
  updatedAt: true,
  courses: { select: { id: true } },
} as const;

type Row = {
  id: string;
  name: string;
  html: string;
  layout: Prisma.JsonValue;
  backgroundImageUrl: string | null;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
  courses: { id: string }[];
};

const toItem = (r: Row): CertificateTemplateItem => ({
  id: r.id,
  name: r.name,
  html: r.html,
  // Written only through certificateLayoutSchema.
  layout: r.layout as CertificateLayout | null,
  backgroundImageUrl: r.backgroundImageUrl,
  isDefault: r.isDefault,
  courseCount: r.courses.length,
  courseIds: r.courses.map((c) => c.id),
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
});

const templateData = (input: CertificateTemplateInput) => ({
  name: input.name,
  // The schema asks for a layout or HTML; a layout always wins, so the two can't drift apart.
  html: input.layout ? buildCertificateHtml(input.layout) : input.html!,
  layout: input.layout ?? Prisma.DbNull,
  backgroundImageUrl: input.backgroundImageUrl ?? null,
  isDefault: input.isDefault,
});

/** Admin CRUD for certificate templates. At most one template is the default. */
@Injectable()
export class CertificateTemplatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfig,
  ) {}

  async list(q: PaginationQuery): Promise<Paginated<CertificateTemplateItem>> {
    const [rows, total] = await Promise.all([
      this.prisma.certificateTemplate.findMany({
        orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        select,
      }),
      this.prisma.certificateTemplate.count(),
    ]);
    return { items: rows.map(toItem), total, page: q.page, pageSize: q.pageSize };
  }

  async get(id: string): Promise<CertificateTemplateItem> {
    const row = await this.prisma.certificateTemplate.findUnique({ where: { id }, select });
    if (!row) throw AppException.notFound();
    return toItem(row);
  }

  async create(input: CertificateTemplateInput): Promise<CertificateTemplateItem> {
    const courses = await this.existingCourses(input.courseIds);
    const row = await this.prisma.$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.certificateTemplate.updateMany({
          where: { isDefault: true },
          data: { isDefault: false },
        });
      }
      return tx.certificateTemplate.create({
        data: {
          ...templateData(input),
          ...(courses && { courses: { connect: courses } }),
        },
        select,
      });
    });
    return toItem(row);
  }

  async update(id: string, input: CertificateTemplateInput): Promise<CertificateTemplateItem> {
    await this.get(id);
    const courses = await this.existingCourses(input.courseIds);
    const row = await this.prisma.$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.certificateTemplate.updateMany({
          where: { isDefault: true, id: { not: id } },
          data: { isDefault: false },
        });
      }
      return tx.certificateTemplate.update({
        where: { id },
        data: {
          ...templateData(input),
          // Courses left out go back to the default template.
          ...(courses && { courses: { set: courses } }),
        },
        select,
      });
    });
    return toItem(row);
  }

  /** Undefined when the caller did not send a course list. */
  private async existingCourses(ids: string[] | undefined): Promise<{ id: string }[] | undefined> {
    if (!ids) return undefined;
    const unique = [...new Set(ids)];
    const found = await this.prisma.course.findMany({
      where: { id: { in: unique } },
      select: { id: true },
    });
    if (found.length !== unique.length) {
      throw AppException.badRequest(ErrorCode.VALIDATION_FAILED, 'Unknown course in courseIds');
    }
    return found;
  }

  /**
   * Deleting is safe for issued certificates: they keep their snapshot and fall back to the
   * course/default/built-in template if the PDF is ever re-rendered (FK is SET NULL).
   */
  async remove(id: string): Promise<void> {
    await this.get(id);
    await this.prisma.certificateTemplate.delete({ where: { id } });
  }

  /** Renders template HTML with sample data, for the admin preview (no PDF). */
  preview(input: CertificateTemplatePreviewInput): { html: string } {
    const sampleVerifyUrl = verifyUrlFor(
      this.config.env.WEB_URL,
      SAMPLE_TEMPLATE_DATA.certificateId,
    );
    return {
      html: renderCertificateHtml(input.html, {
        ...SAMPLE_TEMPLATE_DATA,
        verifyUrl: sampleVerifyUrl,
        qrCode: qrCodeDataUri(sampleVerifyUrl),
        backgroundImageUrl: input.backgroundImageUrl || builtinCertificateBackground(),
      }),
    };
  }
}
