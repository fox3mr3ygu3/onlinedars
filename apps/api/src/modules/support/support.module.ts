import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module';
import { NotificationsModule } from '../notifications/notifications.module';
import {
  AdminSupportController,
  MeSupportController,
  SupportController,
} from './support.controller';
import { SupportService } from './support.service';

@Module({
  imports: [FilesModule, NotificationsModule],
  controllers: [SupportController, MeSupportController, AdminSupportController],
  providers: [SupportService],
})
export class SupportModule {}
