import {
  practiceInputSchema,
  practiceUpdateSchema,
  testCompletenessResponseSchema,
  testToggleSchema,
} from '@onlinedars/shared';
import { createZodDto } from 'nestjs-zod';

export { ReorderDto } from '../../courses/dto/common';

export class PracticeInputDto extends createZodDto(practiceInputSchema) {}
export class PracticeUpdateDto extends createZodDto(practiceUpdateSchema) {}
export class TestToggleDto extends createZodDto(testToggleSchema) {}
export class TestCompletenessDto extends createZodDto(testCompletenessResponseSchema) {}
