/**
 * Hosts whose images Next may resize and convert to WebP (`next/image`). Set at build time with
 * NEXT_PUBLIC_IMAGE_HOSTS: comma-separated origins, e.g. the S3/MinIO public URL and the API's
 * `/files` origin of every environment the image runs in. Images from any other host still show,
 * just unoptimised, so a pasted external link never breaks.
 */
const DEV_DEFAULTS = ['http://localhost:4000', 'http://localhost:9000'];

/** Parses the configured origins (dev falls back to the local API and MinIO). */
export function imageOrigins(
  raw: string | undefined = process.env.NEXT_PUBLIC_IMAGE_HOSTS,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): string[] {
  const list = (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const source = list.length > 0 ? list : nodeEnv === 'production' ? [] : DEV_DEFAULTS;
  const out: string[] = [];
  for (const entry of source) {
    try {
      out.push(new URL(entry).origin);
    } catch {
      // Ignore malformed entries instead of failing the build.
    }
  }
  return [...new Set(out)];
}

/** True when `src` is served from one of the configured hosts and can go through the optimiser. */
export function isOptimizableImage(src: string, origins: string[] = imageOrigins()): boolean {
  try {
    return origins.includes(new URL(src).origin);
  } catch {
    return false;
  }
}
