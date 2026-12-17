import { Module, type Provider } from '@nestjs/common';
import { AppConfig } from '../../config/app-config';
import { CertificatePdfProcessor } from '../../jobs/certificate-pdf.processor';
import {
  BullmqCertificatePdfQueue,
  CertificatePdfQueue,
  InlineCertificatePdfQueue,
  redisUrlFromEnv,
} from '../../jobs/certificate-pdf.queue';
import { createStorage } from '../files/files.module';
import { CertificatePdfService } from './certificate-pdf.service';
import { CertificateRegenerationService } from './certificate-regeneration.service';
import { CertificateTemplatesService } from './certificate-templates.service';
import {
  AdminCertificatesController,
  AdminCertificateTemplatesController,
  CertificatesPublicController,
  MeCertificatesController,
} from './certificates.controller';
import { CertificatesService } from './certificates.service';
import { PdfRenderer, PuppeteerPdfRenderer } from './pdf/pdf-renderer';
import { CertificateStorage } from './storage/certificate-storage';
import { StorageCertificateStorage } from './storage/storage-certificate-storage';

/** Rendering + storage, shared by the API (inline mode) and the worker. */
const pdfProviders: Provider[] = [
  CertificatePdfService,
  { provide: PdfRenderer, useFactory: () => new PuppeteerPdfRenderer() },
  {
    provide: CertificateStorage,
    inject: [AppConfig],
    // Same driver as uploads (STORAGE_DRIVER), so PDFs work on local disk too. The API and the
    // worker must share it: same UPLOAD_DIR for local disk, same bucket for S3.
    useFactory: (config: AppConfig) => new StorageCertificateStorage(createStorage(config)),
  },
];

@Module({
  controllers: [
    CertificatesPublicController,
    MeCertificatesController,
    AdminCertificateTemplatesController,
    AdminCertificatesController,
  ],
  providers: [
    ...pdfProviders,
    CertificatesService,
    CertificateTemplatesService,
    CertificateRegenerationService,
    {
      provide: CertificatePdfQueue,
      inject: [CertificatePdfService],
      useFactory: (pdf: CertificatePdfService) => {
        const url = redisUrlFromEnv();
        return url ? new BullmqCertificatePdfQueue(url) : new InlineCertificatePdfQueue(pdf);
      },
    },
  ],
  exports: [CertificatesService],
})
export class CertificatesModule {}

/** Worker side: consumes the `certificate-pdf` queue. Registered in WorkerModule. */
@Module({
  providers: [...pdfProviders, CertificatePdfProcessor],
})
export class CertificatesWorkerModule {}
