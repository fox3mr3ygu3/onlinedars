import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SINO_CERTIFICATE_HTML } from '@onlinedars/shared';

/**
 * Built-in certificate, used when neither the course nor the platform has an admin-managed
 * template (`CertificateTemplate`). The HTML lives in @onlinedars/shared (the admin editor starts
 * from it too); the background (`assets/sino-background.jpg`) is the academy's certificate with
 * the per-student parts and the director's signature block (signature, stamp, name) blanked out.
 */
export const BUILTIN_CERTIFICATE_HTML = SINO_CERTIFICATE_HTML;

let background: string | undefined;

/**
 * The built-in background as a data URI, so Puppeteer needs no file or network access.
 * `nest build` copies `templates/**\/*.jpg` next to this file (nest-cli.json `assets`).
 */
export function builtinCertificateBackground(): string {
  background ??= `data:image/jpeg;base64,${readFileSync(
    join(__dirname, 'assets', 'sino-background.jpg'),
  ).toString('base64')}`;
  return background;
}
