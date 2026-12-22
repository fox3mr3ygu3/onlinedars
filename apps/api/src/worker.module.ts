import { Module } from '@nestjs/common';
import { SentryModule } from '@sentry/nestjs/setup';
import { ConfigModule } from './config/config.module';
import { AppLoggerModule } from './config/logger.module';
import { CertificatesWorkerModule } from './modules/certificates/certificates.module';
import {
  DocumentPreviewWorkerModule,
  VideoQualityWorkerModule,
} from './modules/files/files.module';
import { PrismaModule } from './prisma/prisma.module';

/**
 * Background worker (BullMQ processors: certificate-pdf, document-preview, video-quality).
 * Phase 1 agents register their processors here.
 */
@Module({
  imports: [
    SentryModule.forRoot(),
    ConfigModule,
    AppLoggerModule,
    PrismaModule,

    // backend-learning: certificate-pdf
    CertificatesWorkerModule,
    // Office lesson files -> PDF for the built-in viewer
    DocumentPreviewWorkerModule,
    // Lesson videos -> 360p, 480p, 720p, 1080p copies
    VideoQualityWorkerModule,
  ],
})
export class WorkerModule {}
