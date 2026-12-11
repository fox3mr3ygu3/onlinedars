import Image from 'next/image';
import { isOptimizableImage } from '@/lib/image-hosts';
import { cn } from '@/lib/utils';

/**
 * Uploaded image (course cover, avatar) that fills its positioned parent. Images from configured
 * hosts are resized to the rendered width and served as WebP; others load as-is. Lazy by
 * default; pass `priority` for the main above-the-fold image.
 */
export function RemoteImage({
  src,
  sizes,
  priority = false,
  className,
}: {
  src: string;
  /** Rendered width hint, e.g. "(min-width: 1024px) 33vw, 100vw". */
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  return (
    <Image
      src={src}
      alt=""
      fill
      sizes={sizes}
      priority={priority}
      unoptimized={!isOptimizableImage(src)}
      className={cn('object-cover', className)}
    />
  );
}
