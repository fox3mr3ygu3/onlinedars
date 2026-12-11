import Image from 'next/image';
import { cn } from '@/lib/utils';

/** Round Sino Education emblem used next to the platform name in every panel. */
export function BrandLogo({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <Image
      src="/brand/sino-logo-256.png"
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
