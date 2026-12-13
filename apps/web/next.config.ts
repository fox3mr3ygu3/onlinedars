import { cpSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import { imageOrigins } from './src/lib/image-hosts';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

// Server-side target for the /api/v1 proxy (browser calls stay same-origin, so the
// httpOnly refresh cookie scoped to /api/v1/auth works in dev and behind Caddy).
const apiUrl = (process.env.API_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');

// Hosts whose uploads go through the image optimiser (resized + WebP). See src/lib/image-hosts.ts.
const optimisedImageOrigins = imageOrigins();

/**
 * The lesson file viewer loads pdf.js from /pdfjs/ at runtime: its worker, fonts and decoders are
 * separate files anyway, and webpack breaks the library in dev. Copied here so every way of
 * starting the app (dev, build, start) has the files of the installed version.
 */
function copyPdfjs(): void {
  const from = path.dirname(
    createRequire(path.join(__dirname, 'package.json')).resolve('pdfjs-dist/package.json'),
  );
  const to = path.join(__dirname, 'public/pdfjs');
  // The legacy build also runs in the older browsers students have on their phones.
  for (const f of ['pdf.min.mjs', 'pdf.worker.min.mjs']) {
    cpSync(path.join(from, 'legacy/build', f), path.join(to, f));
  }
  for (const dir of ['cmaps', 'standard_fonts', 'wasm']) {
    cpSync(path.join(from, dir), path.join(to, dir), { recursive: true });
  }
}
copyPdfjs();

const nextConfig: NextConfig = {
  // Standalone output (used by the Docker image) copies pnpm symlinks, which Windows only allows
  // with Developer Mode. Docker/CI build on Linux; set NEXT_STANDALONE=1 to force it locally.
  output:
    process.platform !== 'win32' || process.env.NEXT_STANDALONE === '1' ? 'standalone' : undefined,
  outputFileTracingRoot: path.join(__dirname, '../../'),
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@onlinedars/shared'],
  // Inline the resolved list (incl. dev defaults) so client components make the same decision.
  env: { NEXT_PUBLIC_IMAGE_HOSTS: optimisedImageOrigins.join(',') },
  images: {
    formats: ['image/webp'],
    minimumCacheTTL: 60 * 60 * 24 * 7,
    remotePatterns: optimisedImageOrigins.map((origin) => {
      const u = new URL(origin);
      return {
        protocol: u.protocol.replace(':', '') as 'http' | 'https',
        hostname: u.hostname,
        port: u.port,
        pathname: '/**',
      };
    }),
  },
  webpack(config) {
    // Bundle the shared package from its ESM TypeScript source. Its `dist` is CommonJS (for the
    // API), which webpack can't tree-shake: importing one enum pulled in every schema + all of
    // zod (~76 kB gzipped per page).
    config.resolve.alias['@onlinedars/shared$'] = path.join(
      __dirname,
      '../../packages/shared/src/index.ts',
    );
    return config;
  },
  async rewrites() {
    return [{ source: '/api/v1/:path*', destination: `${apiUrl}/:path*` }];
  },
};

export default withNextIntl(nextConfig);
