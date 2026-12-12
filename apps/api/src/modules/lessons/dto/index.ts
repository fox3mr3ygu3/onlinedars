import {
  lessonCompletenessResponseSchema,
  lessonCreateSchema,
  lessonMaterialInputSchema,
  lessonMaterialUpdateSchema,
  lessonMoveSchema,
  lessonUpdateSchema,
} from '@onlinedars/shared';
import { createZodDto } from 'nestjs-zod';

export { ReorderDto } from '../../courses/dto/common';

export class LessonCreateDto extends createZodDto(lessonCreateSchema) {}
export class LessonMoveDto extends createZodDto(lessonMoveSchema) {}
export class LessonUpdateDto extends createZodDto(lessonUpdateSchema) {}
export class LessonMaterialInputDto extends createZodDto(lessonMaterialInputSchema) {}
export class LessonMaterialUpdateDto extends createZodDto(lessonMaterialUpdateSchema) {}
export class LessonCompletenessDto extends createZodDto(lessonCompletenessResponseSchema) {}
