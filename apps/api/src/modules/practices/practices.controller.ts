import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type AdminPractice,
  type AdminPracticeDetail,
  CONTENT_ROLES,
  type Paginated,
  type TestCompletenessResponse,
} from '@onlinedars/shared';
import { Roles } from '../../common/decorators';
import type { ContentDeleteResult } from '../courses/content.utils';
import {
  PracticeInputDto,
  PracticeUpdateDto,
  ReorderDto,
  TestCompletenessDto,
  TestToggleDto,
} from './dto';
import { PracticesService } from './practices.service';

@ApiTags('admin: practices')
@ApiBearerAuth()
@Roles(...CONTENT_ROLES)
@Controller('admin')
export class PracticesController {
  constructor(private readonly practices: PracticesService) {}

  // ---------- the test of a lesson ----------

  @Get('lessons/:id/completeness')
  @ApiOperation({ summary: '4×6 counters of the test: practices n/4, questions n/6, ready' })
  @ApiOkResponse({ type: TestCompletenessDto })
  lessonCompleteness(@Param('id') lessonId: string): Promise<TestCompletenessResponse> {
    return this.practices.completeness({ lessonId });
  }

  @Post('lessons/:id/test')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Switch the lesson test on/off; 409 TEST_INCOMPLETE (details = counters) unless 4×6',
  })
  @ApiOkResponse({ type: TestCompletenessDto })
  setLessonTest(
    @Param('id') lessonId: string,
    @Body() dto: TestToggleDto,
  ): Promise<TestCompletenessResponse> {
    return this.practices.setTest({ lessonId }, dto.enabled);
  }

  @Get('lessons/:id/practices')
  list(@Param('id') lessonId: string): Promise<Paginated<AdminPractice>> {
    return this.practices.listFor({ lessonId });
  }

  @Post('lessons/:id/practices')
  @ApiOperation({ summary: 'Add a practice; 409 LESSON_PRACTICE_LIMIT when the lesson has 4' })
  create(@Param('id') lessonId: string, @Body() dto: PracticeInputDto): Promise<AdminPractice> {
    return this.practices.create({ lessonId }, dto);
  }

  @Patch('lessons/:id/practices/reorder')
  reorder(
    @Param('id') lessonId: string,
    @Body() dto: ReorderDto,
  ): Promise<Paginated<AdminPractice>> {
    return this.practices.reorder({ lessonId }, dto.ids);
  }

  // ---------- the test at the end of a module ----------

  @Get('modules/:id/completeness')
  @ApiOperation({ summary: '4×6 counters of the module test' })
  @ApiOkResponse({ type: TestCompletenessDto })
  moduleCompleteness(@Param('id') moduleId: string): Promise<TestCompletenessResponse> {
    return this.practices.completeness({ moduleId });
  }

  @Post('modules/:id/test')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Switch the module test on/off; 409 TEST_INCOMPLETE (details = counters) unless 4×6',
  })
  @ApiOkResponse({ type: TestCompletenessDto })
  setModuleTest(
    @Param('id') moduleId: string,
    @Body() dto: TestToggleDto,
  ): Promise<TestCompletenessResponse> {
    return this.practices.setTest({ moduleId }, dto.enabled);
  }

  @Get('modules/:id/practices')
  listOfModule(@Param('id') moduleId: string): Promise<Paginated<AdminPractice>> {
    return this.practices.listFor({ moduleId });
  }

  @Post('modules/:id/practices')
  @ApiOperation({ summary: 'Add a practice to the module test; 409 LESSON_PRACTICE_LIMIT at 4' })
  createInModule(
    @Param('id') moduleId: string,
    @Body() dto: PracticeInputDto,
  ): Promise<AdminPractice> {
    return this.practices.create({ moduleId }, dto);
  }

  @Patch('modules/:id/practices/reorder')
  reorderInModule(
    @Param('id') moduleId: string,
    @Body() dto: ReorderDto,
  ): Promise<Paginated<AdminPractice>> {
    return this.practices.reorder({ moduleId }, dto.ids);
  }

  // ---------- one practice ----------

  @Get('practices/:id')
  @ApiOperation({ summary: 'Practice with questions incl. correct answers (staff only)' })
  get(@Param('id') id: string): Promise<AdminPracticeDetail> {
    return this.practices.get(id);
  }

  @Patch('practices/:id')
  update(@Param('id') id: string, @Body() dto: PracticeUpdateDto): Promise<AdminPractice> {
    return this.practices.update(id, dto);
  }

  @Delete('practices/:id')
  @ApiOperation({
    summary: 'Delete a practice; a test that is on is switched off (testDisabled: true)',
  })
  remove(@Param('id') id: string): Promise<ContentDeleteResult> {
    return this.practices.remove(id);
  }
}
