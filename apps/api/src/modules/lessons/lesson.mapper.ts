import type { AdminLessonMaterial, AdminLessonSummary } from '@onlinedars/shared';
import type { Lesson, LessonMaterial, Prisma } from '@prisma/client';
import { computeCompleteness, iso, type PracticeCountRow } from '../courses/content.utils';
import { toMaterialView } from '../media/media-url';

/** Prisma select for a lesson summary row incl. what the 4×6 counters need. */
export const lessonSummarySelect = {
  id: true,
  moduleId: true,
  title: true,
  summary: true,
  durationMinutes: true,
  position: true,
  isRequired: true,
  isPreview: true,
  isPublished: true,
  publishedAt: true,
  practices: {
    select: { id: true, title: true, position: true, _count: { select: { questions: true } } },
    orderBy: { position: 'asc' },
  },
  materials: { select: { type: true }, orderBy: { position: 'asc' } },
  _count: { select: { progress: true } },
} satisfies Prisma.LessonSelect;

export type LessonSummaryRow = Pick<
  Lesson,
  | 'id'
  | 'moduleId'
  | 'title'
  | 'summary'
  | 'durationMinutes'
  | 'position'
  | 'isRequired'
  | 'isPreview'
  | 'isPublished'
  | 'publishedAt'
> & {
  practices: PracticeCountRow[];
  materials: Pick<LessonMaterial, 'type'>[];
  _count: { progress: number };
};

export function toAdminLessonSummary(l: LessonSummaryRow): AdminLessonSummary {
  const completeness = computeCompleteness(l);
  return {
    id: l.id,
    moduleId: l.moduleId,
    title: l.title,
    summary: l.summary,
    durationMinutes: l.durationMinutes,
    position: l.position,
    isRequired: l.isRequired,
    isPreview: l.isPreview,
    isPublished: l.isPublished,
    publishedAt: iso(l.publishedAt),
    practiceCount: completeness.practices,
    questionCount: completeness.totalQuestions,
    materialTypes: l.materials.map((m) => m.type),
    progressCount: l._count.progress,
    ready: completeness.ready,
  };
}

export function toAdminMaterial(m: LessonMaterial): AdminLessonMaterial {
  const { videoStreamUrl, documentUrl } = toMaterialView(m);
  return {
    id: m.id,
    lessonId: m.lessonId,
    type: m.type,
    title: m.title,
    content: m.content,
    fileKey: m.fileKey,
    fileUrl: m.fileUrl,
    mimeType: m.mimeType,
    sizeBytes: m.sizeBytes,
    videoUrl: m.videoUrl,
    videoKey: m.videoKey,
    videoStreamUrl,
    documentUrl,
    position: m.position,
  };
}
