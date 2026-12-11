import './instrument';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './bootstrap';
import { AppConfig } from './config/app-config';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  configureApp(app);
  // Large lesson-video uploads (up to 2 GB) can take longer than Node's default 5 minutes.
  (app.getHttpServer() as import('node:http').Server).requestTimeout = 60 * 60 * 1000;
  const { PORT } = app.get(AppConfig).env;
  await app.listen(PORT, '0.0.0.0');
}

void bootstrap();
