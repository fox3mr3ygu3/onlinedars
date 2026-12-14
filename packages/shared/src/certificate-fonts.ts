/**
 * Open-licence fonts (OFL) for certificate fields. The admin editor loads them as web fonts and
 * the server puts the same files into the page it prints, so both measure text the same way. All
 * of them have Uzbek Latin and Russian letters; `lacksUzbekCyrillic` marks the ones without қ, ғ, ҳ.
 */
export const CERTIFICATE_FONT_IDS = [
  'times',
  'arial',
  'calibri',
  'montserrat',
  'roboto',
  'playfair',
  'cormorant',
  'great-vibes',
  'marck',
] as const;
export type CertificateFontId = (typeof CERTIFICATE_FONT_IDS)[number];

export interface CertificateFontInfo {
  /** Shown to the admin; font names are not translated. */
  label: string;
  family: string;
  /** npm package `@fontsource/<files>` with the font files. */
  files: string;
  fallback: string;
  /** Handwriting fonts come in one weight, without italics. */
  isScript?: boolean;
  lacksUzbekCyrillic?: boolean;
  /** Height above and below the baseline, as parts of the font size. */
  ascent: number;
  descent: number;
}

const SERIF = "'Liberation Serif', 'Times New Roman', serif";
const SANS = "'Liberation Sans', Arial, sans-serif";

export const CERTIFICATE_FONT_LIST: Record<CertificateFontId, CertificateFontInfo> = {
  // Tinos, Arimo and Carlito have the same letter widths as the fonts they are named after here.
  times: {
    label: 'Times New Roman',
    family: 'Tinos',
    files: 'tinos',
    fallback: SERIF,
    ascent: 0.891,
    descent: 0.216,
  },
  arial: {
    label: 'Arial',
    family: 'Arimo',
    files: 'arimo',
    fallback: SANS,
    ascent: 0.905,
    descent: 0.212,
  },
  calibri: {
    label: 'Calibri',
    family: 'Carlito',
    files: 'carlito',
    fallback: SANS,
    ascent: 0.952,
    descent: 0.269,
  },
  montserrat: {
    label: 'Montserrat',
    family: 'Montserrat',
    files: 'montserrat',
    fallback: SANS,
    ascent: 0.968,
    descent: 0.251,
  },
  roboto: {
    label: 'Roboto',
    family: 'Roboto',
    files: 'roboto',
    fallback: SANS,
    ascent: 0.95,
    descent: 0.25,
  },
  playfair: {
    label: 'Playfair Display',
    family: 'Playfair Display',
    files: 'playfair-display',
    fallback: SERIF,
    ascent: 1.082,
    descent: 0.251,
    lacksUzbekCyrillic: true,
  },
  cormorant: {
    label: 'Cormorant Garamond',
    family: 'Cormorant Garamond',
    files: 'cormorant-garamond',
    fallback: SERIF,
    ascent: 0.924,
    descent: 0.287,
  },
  'great-vibes': {
    label: 'Great Vibes',
    family: 'Great Vibes',
    files: 'great-vibes',
    fallback: SERIF,
    ascent: 0.851,
    descent: 0.401,
    isScript: true,
    lacksUzbekCyrillic: true,
  },
  marck: {
    label: 'Marck Script',
    family: 'Marck Script',
    files: 'marck-script',
    fallback: SERIF,
    ascent: 0.864,
    descent: 0.385,
    isScript: true,
    lacksUzbekCyrillic: true,
  },
};

export function certificateFontFamily(id: CertificateFontId): string {
  const { family, fallback } = CERTIFICATE_FONT_LIST[id];
  return `'${family}', ${fallback}`;
}

const SIMILAR: [RegExp, CertificateFontId][] = [
  [/marck|caveat|bad ?script|pacifico|shadows|handw/i, 'marck'],
  [
    /vibes|script|brush|allura|parisienne|alex|pinyon|tangerine|dancing|sacramento|calligra|corsiva|chancery|signature|edwardian|kunstler|vivaldi|segoe ?print/i,
    'great-vibes',
  ],
  [/cormorant|garamond|cinzel|trajan|gara|sabon/i, 'cormorant'],
  [/playfair|bodoni|didot|abril|baskerville|libre ?caslon|yeseva/i, 'playfair'],
  [/calibri|carlito|candara|corbel/i, 'calibri'],
  [/montserrat|gotham|poppins|raleway|futura|avenir|league|century ?gothic|nunito/i, 'montserrat'],
  [
    /roboto|open ?sans|noto ?sans|lato|inter|segoe|source ?sans|ubuntu|pt ?sans|dejavu ?sans/i,
    'roboto',
  ],
  [/arial|helvetica|arimo|liberation ?sans|verdana|tahoma|sans/i, 'arial'],
];

/** The closest bundled font to one used in a PDF, by its name. */
export function closestCertificateFont(name: string, isSerif: boolean): CertificateFontId {
  const plain = name.replace(/[-_]/g, ' ');
  return (
    SIMILAR.find(([re]) => re.test(plain))?.[1] ??
    (isSerif
      ? 'times'
      : /serif|times|roman|georgia|cambria|caladea|tinos|merriweather|lora|book/i.test(plain)
        ? 'times'
        : 'arial')
  );
}
