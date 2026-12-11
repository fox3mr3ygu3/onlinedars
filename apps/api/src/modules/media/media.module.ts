import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module';
import { ProgressModule } from '../progress/progress.module';
import { MediaController } from './media.controller';
import { MediaService } from './media.service';

/** Private lesson videos: media cookie + access check on every stream request. */
@Module({
  imports: [FilesModule, ProgressModule],
  controllers: [MediaController],
  providers: [MediaService],
})
export class MediaModule {}
