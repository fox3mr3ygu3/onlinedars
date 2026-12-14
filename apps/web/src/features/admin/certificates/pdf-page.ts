import type { PDFPageProxy } from 'pdfjs-dist';
import { type OpCodes, type PdfFont, type RemovedGlyphs, TextCollector } from './pdf-text';

interface OperatorList {
  fnArray: number[];
  argsArray: (unknown[] | null)[];
}

/** pdf.js keeps the drawing steps of a running render here; it has no public way to them. */
function operatorListOf(page: PDFPageProxy): OperatorList {
  const states = (
    page as unknown as { _intentStates?: Map<string, { operatorList?: OperatorList }> }
  )._intentStates;
  const list = states && [...states.values()].at(-1)?.operatorList;
  if (!list) throw new Error('pdf.js changed: the drawing steps of a page were not found');
  return list;
}

/**
 * Draws the page without the `removed` letters and returns all its letters. Reading and removing
 * happen while the page is drawn, so both always see the same steps.
 */
export async function drawPage(
  page: PDFPageProxy,
  ops: OpCodes,
  canvas: HTMLCanvasElement,
  scale: number,
  removed?: RemovedGlyphs,
  isLayerVisible?: (group: unknown) => boolean,
): Promise<TextCollector> {
  const viewport = page.getViewport({ scale });
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const text = new TextCollector(
    ops,
    page.getViewport({ scale: 1 }).transform as never,
    (id) => (page.commonObjs.has(id) ? (page.commonObjs.get(id) as PdfFont) : null),
    isLayerVisible,
  );
  let list: OperatorList | null = null;
  let done = -1;
  const task = page.render({
    canvas,
    viewport,
    // Not "display": that one waits for animation frames, which stop in a background tab.
    intent: 'print',
    operationsFilter: (i) => {
      // A step that waits for a font or picture is asked for again.
      if (i <= done) return true;
      done = i;
      const { fnArray, argsArray } = (list ??= operatorListOf(page));
      const changed = text.step(fnArray[i]!, argsArray[i] ?? null, removed);
      if (changed) argsArray[i] = changed;
      return true;
    },
  });
  list = operatorListOf(page);
  await task.promise;
  return text;
}
