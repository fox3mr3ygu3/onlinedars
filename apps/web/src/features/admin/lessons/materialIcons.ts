import type { LessonMaterialType } from '@onlinedars/shared';
import { FileText, Film, ImageIcon, type LucideIcon, Paperclip } from 'lucide-react';

export const MATERIAL_ICONS: Record<LessonMaterialType, LucideIcon> = {
  TEXT: FileText,
  IMAGE: ImageIcon,
  FILE: Paperclip,
  VIDEO: Film,
};
