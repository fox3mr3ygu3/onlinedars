import Image from 'next/image';
import { isOptimizableImage } from '@/lib/image-hosts';
import { cn } from '@/lib/utils';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export function TeacherAvatar({
  name,
  photoUrl,
  className,
}: {
  name: string;
  photoUrl: string | null;
  className?: string;
}) {
  if (photoUrl) {
    return (
      // 160px source covers the largest avatar (80px) on 2x screens.
      <Image
        src={photoUrl}
        alt=""
        width={160}
        height={160}
        unoptimized={!isOptimizableImage(photoUrl)}
        className={cn('size-12 shrink-0 rounded-full object-cover', className)}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        'from-primary to-brand-sky flex size-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-bold text-white',
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
