import { type LessonMaterialInput, LessonMaterialType, UploadPurpose } from '@onlinedars/shared';
import { uploadFile, uploadVideo } from '@/lib/api/admin/content';
import type { UploadKind } from './programModel';

/** Stores the file (videos privately) and returns the lesson material that points to it. */
export async function uploadMaterial(
  file: File,
  kind: UploadKind,
  onProgress: (fraction: number) => void,
): Promise<LessonMaterialInput> {
  if (kind === LessonMaterialType.VIDEO) {
    const v = await uploadVideo(file, onProgress);
    return { type: kind, videoKey: v.key, mimeType: v.mimeType, sizeBytes: v.sizeBytes };
  }
  const isImage = kind === LessonMaterialType.IMAGE;
  const f = await uploadFile(file, isImage ? UploadPurpose.IMAGE : UploadPurpose.FILE, onProgress);
  return {
    type: kind,
    // Students see a download by its file name.
    title: isImage ? null : file.name.slice(0, 200),
    fileUrl: f.url,
    fileKey: f.key,
    mimeType: f.mimeType,
    sizeBytes: f.sizeBytes,
  };
}
