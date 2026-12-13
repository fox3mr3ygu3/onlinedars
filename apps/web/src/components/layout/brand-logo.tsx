import Image from 'next/image';
import { cn } from '@/lib/utils';

/** The academy's round emblem. Use `Brand` for the emblem with the name. */
export function BrandLogo({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <Image
      src="/brand/sino-logo.png"
      alt=""
      aria-hidden
      width={size}
      height={size}
      priority
      className={cn('shrink-0 rounded-full', className)}
      style={{ width: size, height: size }}
    />
  );
}
