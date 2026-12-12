import {
  type ArgumentsHost,
  Body,
  Catch,
  Controller,
  type ExceptionFilter,
  Get,
  Param,
  PayloadTooLargeException,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  CONTENT_ROLES,
  ErrorCode,
  UPLOAD_MAX_BYTES,
  type UploadedFile as UploadedFileResult,
  uploadedFileSchema,
  type UploadedVideo,
  uploadedVideoSchema,
  uploadFieldsSchema,
  VIDEO_UPLOAD_MAX_BYTES,
  videoUploadQuerySchema,
} from '@onlinedars/shared';
import type { Request, Response } from 'express';
import { createZodDto } from 'nestjs-zod';
import { Public, Roles } from '../../common/decorators';
import { AppException } from '../../common/errors/app.exception';
import { toErrorBody } from '../../common/filters/all-exceptions.filter';
import { FilesService, type IncomingDiskFile, type IncomingFile } from './files.service';
import { STORAGE_KEY_RE } from './storage/storage.service';
import { streamObject } from './stream-object';

class UploadFieldsDto extends createZodDto(uploadFieldsSchema) {}
class VideoUploadQueryDto extends createZodDto(videoUploadQuerySchema) {}
class UploadedFileDto extends createZodDto(uploadedFileSchema) {}
class UploadedVideoDto extends createZodDto(uploadedVideoSchema) {}

const HARD_LIMIT = Math.max(...Object.values(UPLOAD_MAX_BYTES));

/** Course intro videos: streamed with Range support instead of being read into memory. */
const PUBLIC_VIDEO_RE = /\.(mp4|webm)$/;

/** Videos are written to a temp folder while uploading (never held in memory). */
export const VIDEO_UPLOAD_TMP_DIR = join(tmpdir(), 'onlinedars-video-uploads');

function tooLarge(host: ArgumentsHost, maxBytes: number): void {
  const body = toErrorBody(
    new AppException(ErrorCode.FILE_TOO_LARGE, 413, `Max ${maxBytes} bytes`, { maxBytes }),
  );
  host.switchToHttp().getResponse<Response>().status(413).json(body);
}

/** Multer's "file too large" → 413 FILE_TOO_LARGE with the stable error shape. */
@Catch(PayloadTooLargeException)
export class UploadTooLargeFilter implements ExceptionFilter {
  catch(_e: PayloadTooLargeException, host: ArgumentsHost): void {
    tooLarge(host, HARD_LIMIT);
  }
}

@Catch(PayloadTooLargeException)
export class VideoTooLargeFilter implements ExceptionFilter {
  catch(_e: PayloadTooLargeException, host: ArgumentsHost): void {
    tooLarge(host, VIDEO_UPLOAD_MAX_BYTES);
  }
}

@ApiTags('admin: files')
@ApiBearerAuth()
@Roles(...CONTENT_ROLES)
@Controller('admin/files')
export class AdminFilesController {
  constructor(private readonly files: FilesService) {}

  @Post()
  @UseFilters(UploadTooLargeFilter)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: HARD_LIMIT, files: 1 } }))
  @ApiOperation({
    summary: 'Upload an image (≤5 MB: jpeg/png/webp/gif) or file (≤50 MB: pdf/office/zip/txt/csv)',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: { type: 'string', format: 'binary' },
        purpose: { type: 'string', enum: ['IMAGE', 'FILE'], default: 'FILE' },
      },
    },
  })
  @ApiCreatedResponse({ type: UploadedFileDto })
  upload(
    @UploadedFile() file: IncomingFile | undefined,
    @Body() fields: UploadFieldsDto,
  ): Promise<UploadedFileResult> {
    return this.files.upload(file, fields.purpose);
  }

  @Post('video')
  @UseFilters(VideoTooLargeFilter)
  @UseInterceptors(
    FileInterceptor('file', {
      dest: VIDEO_UPLOAD_TMP_DIR,
      limits: { fileSize: VIDEO_UPLOAD_MAX_BYTES, files: 1 },
    }),
  )
  @ApiOperation({
    summary:
      'Upload a lesson video (mp4/webm, ≤2 GB) to private storage. Store the returned `key` as ' +
      'the material `videoKey`; it is only playable through GET /media/materials/:id. With ' +
      '`?visibility=public` (course intro videos) the file is public and the response has a `url` ' +
      'to store as the course `introVideoUrl`.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiCreatedResponse({ type: UploadedVideoDto })
  uploadVideo(
    @UploadedFile() file: IncomingDiskFile | undefined,
    @Query() query: VideoUploadQueryDto,
  ): Promise<UploadedVideo | UploadedFileResult> {
    return query.visibility === 'public'
      ? this.files.uploadPublicVideo(file)
      : this.files.uploadVideo(file);
  }
}

/** Serves uploads when the local-disk (dev) or memory (test) driver is active; S3 serves its own. */
@ApiTags('files')
@Controller('files')
export class PublicFilesController {
  constructor(private readonly files: FilesService) {}

  @Public()
  @Get(':year/:month/:name')
  @ApiOperation({ summary: 'Download an uploaded file (local storage driver only)' })
  async serve(
    @Param('year') year: string,
    @Param('month') month: string,
    @Param('name') name: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const key = `uploads/${year}/${month}/${name}`;
    if (this.files.driver === 's3' || !STORAGE_KEY_RE.test(key)) throw AppException.notFound();
    if (PUBLIC_VIDEO_RE.test(name)) {
      const info = await this.files.stat(key);
      if (!info) throw AppException.notFound();
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('Content-Disposition', 'inline');
      return streamObject(req, res, info, (range) => this.files.readRange(key, range));
    }
    const obj = await this.files.read(key);
    if (!obj) throw AppException.notFound();
    res.setHeader('Content-Type', obj.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader(
      'Content-Disposition',
      obj.contentType.startsWith('image/') ? 'inline' : `attachment; filename="${name}"`,
    );
    res.send(obj.body);
  }
}
