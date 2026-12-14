/** Smaller print is hard to read on paper; the editor warns about it. */
export const CERTIFICATE_READABLE_PT = 7;

/** The parts of the DOM used here (this package is also compiled without the DOM types). */
interface Rect {
  width: number;
  height: number;
}
interface TextElement {
  style: { fontSize: string; overflow: string };
  getBoundingClientRect(): Rect;
  ownerDocument: {
    createRange(): { selectNodeContents(n: never): void; getBoundingClientRect(): Rect };
  };
}
export interface FitBox {
  dataset: Record<string, string | undefined>;
  firstElementChild: unknown;
  getBoundingClientRect(): Rect;
  style: { overflow: string };
}
export interface FitRoot {
  querySelectorAll(selector: string): Iterable<unknown>;
}

/**
 * Makes the text of every `[data-fit]` box fit: normal size first, on as many lines as the box has
 * room for, then smaller until it fits. Returns the size in pt of each box, in page order.
 *
 * The editor calls it on its preview, and the server runs the same function inside the page it
 * prints. It is sent there as text, so it must not use anything from outside its own body.
 */
export function fitCertificateText(root: FitRoot): number[] {
  const SMALLEST = 3;
  return Array.from(root.querySelectorAll('[data-fit]') as Iterable<FitBox>, (box) => {
    const text = box.firstElementChild as TextElement;
    const normal = Number(box.dataset.fit);
    const fits = (size: number) => {
      text.style.fontSize = `${size}pt`;
      const room = box.getBoundingClientRect();
      const range = text.ownerDocument.createRange();
      range.selectNodeContents(text as never);
      // A hair of tolerance: the same text is measured at different zoom levels.
      return (
        text.getBoundingClientRect().height <= room.height * 1.005 &&
        range.getBoundingClientRect().width <= room.width * 1.002
      );
    };
    box.style.overflow = 'visible';
    if (fits(normal)) return normal;
    // In tenths of a pt: the biggest size that fits.
    let low = Math.min(SMALLEST, normal) * 10;
    let high = normal * 10;
    while (high - low > 1) {
      const middle = Math.floor((low + high) / 2);
      if (fits(middle / 10)) low = middle;
      else high = middle;
    }
    const size = low / 10;
    // Not even the smallest print fits: cut it off rather than cover other text.
    if (!fits(size)) box.style.overflow = 'hidden';
    return size;
  });
}

/** Runs the fitting inside a page (`page.evaluate`), after its fonts are there. */
export const CERTIFICATE_FIT_SCRIPT = `(async () => {
  void document.body.offsetHeight;
  await document.fonts.ready;
  return (${fitCertificateText.toString()})(document);
})()`;
