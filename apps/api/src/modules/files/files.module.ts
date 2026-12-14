import { resolve } from 'node:path';
import { Logger, Module } from '@nestjs/common';
import { AppConfig } from '../../config/app-config';
import { redisUrlFromEnv } from '../../jobs/certificate-pdf.queue';
import { DocumentPreviewProcessor } from '../../jobs/document-preview.processor';
import {
  BullmqDocumentPreviewQueue,
  DocumentPreviewQueue,
} from '../../jobs/document-preview.queue';
import { InlineFileJobQueue } from '../../jobs/file-job.queue';
import { VideoQualityProcessor } from '../../jobs/video-quality.processor';
import { BullmqVideoQualityQueue, VideoQualityQueue } from '../../jobs/video-quality.queue';
import { PrismaService } from '../../prisma/prisma.service';
import { DocumentPreviewService } from './document-preview.service';
import { AdminFilesController, PublicFilesController } from './files.controller';
import { FilesService } from './files.service';
import { MaterialFilesService } from './material-files.service';
import { LocalDiskStorageService } from './storage/local-disk-storage.service';
import { MemoryStorageService } from './storage/memory-storage.service';
import { S3StorageService } from './storage/s3-storage.service';
import { type StorageDriver, StorageService } from './storage/storage.service';
import { VideoQualityService } from './video-quality.service';

/**
 * Picks the storage driver:
 * - `STORAGE_DRIVER=s3|local|memory` wins when set;
 * - otherwise S3 when `S3_ENDPOINT` is set in the environment (not just the config default),
 *   memory under NODE_ENV=test, else local disk (`UPLOAD_DIR`, default `<cwd>/.uploads`).
 */
export function chooseDriver(env: NodeJS.ProcessEnv): StorageDriver {
  const forced = env.STORAGE_DRIVER?.trim().toLowerCase();
  if (forced === 's3' || forced === 'local' || forced === 'memory') return forced;
  if (env.NODE_ENV === 'test') return 'memory';
  return env.S3_ENDPOINT?.trim() ? 's3' : 'local';
}

export function createStorage(
  config: AppConfig,
  env: NodeJS.ProcessEnv = process.env,
): StorageService {
  const driver = chooseDriver(env);
  const filesBase = (
    config.env.FILES_PUBLIC_URL ?? `${config.env.API_URL.replace(/\/+$/, '')}/files`
  ).replace(/\/+$/, '');
  switch (driver) {
    case 's3':
      return new S3StorageService({
        endpoint: config.env.S3_ENDPOINT,
        region: env.S3_REGION?.trim() || 'us-east-1',
        bucket: config.env.S3_BUCKET,
        accessKey: config.env.S3_ACCESS_KEY,
        secretKey: config.env.S3_SECRET_KEY,
        publicUrl: config.env.S3_PUBLIC_URL,
      });
    case 'memory':
      return new MemoryStorageService(filesBase);
    case 'local':
    default:
      return new LocalDiskStorageService(
        env.UPLOAD_DIR?.trim() || resolve(process.cwd(), '.uploads'),
        filesBase,
      );
  }
}

@Module({
  controllers: [AdminFilesController, PublicFilesController],
  providers: [
    {
      provide: StorageService,
      inject: [AppConfig],
      useFactory: (config: AppConfig) => {
        const storage = createStorage(config);
        new Logger('FilesModule').log(`Storage driver: ${storage.driver}`);
        return storage;
      },
    },
    {
      provide: DocumentPreviewQueue,
      inject: [StorageService],
      useFactory: (storage: StorageService) => {
        const url = redisUrlFromEnv();
        return url
          ? new BullmqDocumentPreviewQueue(url)
          : new InlineFileJobQueue(new DocumentPreviewService(storage));
      },
    },
    {
      provide: VideoQualityQueue,
      inject: [StorageService, PrismaService],
      useFactory: (storage: StorageService, prisma: PrismaService) => {
        const url = redisUrlFromEnv();
        return url
          ? new BullmqVideoQualityQueue(url)
          : new InlineFileJobQueue(new VideoQualityService(prisma, storage));
      },
    },
    FilesService,
    MaterialFilesService,
  ],
  exports: [
    StorageService,
    FilesService,
    MaterialFilesService,
    DocumentPreviewQueue,
    VideoQualityQueue,
  ],
})
export class FilesModule {}

/** Worker side: consumes the `document-preview` queue. Registered in WorkerModule. */
@Module({
  providers: [
    {
      provide: DocumentPreviewService,
      inject: [AppConfig],
      useFactory: (config: AppConfig) => new DocumentPreviewService(createStorage(config)),
    },
    DocumentPreviewProcessor,
  ],
})
export class DocumentPreviewWorkerModule {}

/** Worker side: consumes the `video-quality` queue. Registered in WorkerModule. */
@Module({
  providers: [
    {
      provide: VideoQualityService,
      inject: [AppConfig, PrismaService],
      useFactory: (config: AppConfig, prisma: PrismaService) =>
        new VideoQualityService(prisma, createStorage(config)),
    },
    VideoQualityProcessor,
  ],
})
export class VideoQualityWorkerModule {}
