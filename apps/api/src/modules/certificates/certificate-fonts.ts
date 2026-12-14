import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import {
  CERTIFICATE_FONT_IDS,
  CERTIFICATE_FONT_LIST,
  CERTIFICATE_FONTS_SLOT,
  type CertificateFontId,
} from '@onlinedars/shared';

const resolve = createRequire(__filename).resolve;
const SUBSETS = /-(latin|latin-ext|cyrillic|cyrillic-ext)-\d+-/;
const FACE = /@font-face\s*\{[^}]*\}/g;

const cache = new Map<CertificateFontId, string>();

/** `@font-face` rules of a bundled font with the files inlined: the printed page has no network. */
export function certificateFontCss(id: CertificateFontId): string {
  const cached = cache.get(id);
  if (cached !== undefined) return cached;
  const dir = dirname(resolve(`@fontsource/${CERTIFICATE_FONT_LIST[id].files}/package.json`));
  const css = ['400', '700', '400-italic', '700-italic']
    .map((name) => join(dir, `${name}.css`))
    .filter((file) => existsSync(file))
    .flatMap((file) => readFileSync(file, 'utf8').match(FACE) ?? [])
    .filter((face) => SUBSETS.test(face))
    .map((face) =>
      face.replace(/src:[^;]*;/, (src) => {
        const file = /files\/[\w-]+\.woff2/.exec(src)![0];
        const data = readFileSync(join(dir, file)).toString('base64');
        return `src:url(data:font/woff2;base64,${data}) format('woff2');`;
      }),
    )
    .join('\n');
  cache.set(id, css);
  return css;
}

/** Puts the fonts a template uses into its page; HTML without the slot stays as it is. */
export function withCertificateFonts(html: string): string {
  if (!html.includes(CERTIFICATE_FONTS_SLOT)) return html;
  const used = CERTIFICATE_FONT_IDS.filter((id) =>
    html.includes(`font-family:'${CERTIFICATE_FONT_LIST[id].family}'`),
  );
  const style = `<style>${used.map(certificateFontCss).join('\n')}</style>`;
  return html.replace(CERTIFICATE_FONTS_SLOT, () => style);
}
