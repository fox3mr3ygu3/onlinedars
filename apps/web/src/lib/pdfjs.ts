type Pdfjs = typeof import('pdfjs-dist');

const PDFJS = '/pdfjs';

/** Options of `getDocument`: where the fonts and decoders some PDFs need are served from. */
export const PDF_ASSETS = {
  cMapUrl: `${PDFJS}/cmaps/`,
  cMapPacked: true,
  standardFontDataUrl: `${PDFJS}/standard_fonts/`,
  wasmUrl: `${PDFJS}/wasm/`,
} as const;

let library: Promise<Pdfjs> | null = null;

/** pdf.js is served from /pdfjs (see next.config.ts) and only loaded when a file is opened. */
export function loadPdfjs(): Promise<Pdfjs> {
  library ??= (
    import(/* webpackIgnore: true */ `${PDFJS}/pdf.min.mjs` as string) as Promise<Pdfjs>
  ).then(
    (lib) => {
      lib.GlobalWorkerOptions.workerSrc = `${PDFJS}/pdf.worker.min.mjs`;
      return lib;
    },
    (e: unknown) => {
      library = null; // offline for a moment: the next try loads it again
      throw e;
    },
  );
  return library;
}
