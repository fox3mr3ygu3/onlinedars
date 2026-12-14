/**
 * Reads the text of a PDF page out of the drawing steps of pdf.js, so every piece is known by the
 * exact glyphs that draw it. The same glyphs can then be left out when the page is drawn again:
 * nothing is painted over, so gradients and pictures behind the text stay untouched.
 */

type Matrix = readonly [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

/** pdf.js operation numbers (`OPS`) used here. */
export type OpCodes = Record<string, number>;

/** What pdf.js knows about a font. */
export interface PdfFont {
  name?: string;
  bold?: boolean;
  black?: boolean;
  italic?: boolean;
  fallbackName?: string;
  fontMatrix?: readonly number[];
  vertical?: boolean;
}

/** One item of a `showText` step: a letter, or a number that moves the pen. */
export type PdfGlyph =
  number | null | { unicode: string; width: number; isSpace?: boolean; fontChar?: string };

/** One letter on the page, in pt from the top left corner. */
export interface PageGlyph {
  text: string;
  /** Which `showText` step draws it (counted from 0), and its place in that step. */
  step: number;
  index: number;
  x: number;
  y: number;
  width: number;
  size: number;
  /** Degrees, clockwise. */
  angle: number;
  /** Hex colour; null when the text is filled with a gradient or pattern. */
  color: string | null;
  font: { name: string; bold: boolean; italic: boolean; serif: boolean };
}

interface TextState {
  ctm: Matrix;
  textMatrix: Matrix;
  x: number;
  y: number;
  lineX: number;
  lineY: number;
  font: PdfFont | null;
  fontSize: number;
  charSpacing: number;
  wordSpacing: number;
  hScale: number;
  rise: number;
  leading: number;
  mode: number;
  color: string | null;
}

const INVISIBLE_TEXT = 3;

/** How far the pen moves for a letter, in text space before horizontal scaling. */
function advance(glyph: Exclude<PdfGlyph, number | null>, s: TextState): number {
  const unit = s.font?.fontMatrix?.[0] ?? 0.001;
  const direction = s.fontSize < 0 ? -1 : 1;
  const spacing = (glyph.isSpace ? s.wordSpacing : 0) + s.charSpacing;
  return glyph.width * unit * Math.abs(s.fontSize) + spacing * direction;
}

/** Follows the drawing steps of a page and collects its letters; `step` is called for each one. */
export class TextCollector {
  readonly glyphs: PageGlyph[] = [];
  /** Some text is there but can't be seen (a scan with recognised text under it). */
  hasInvisibleText = false;
  private steps = 0;
  private stack: TextState[] = [];
  private s: TextState;
  private hidden = 0;
  private marked: boolean[] = [];

  constructor(
    private readonly ops: OpCodes,
    viewport: Matrix,
    private readonly getFont: (id: string) => PdfFont | null,
    private readonly isLayerVisible: (group: unknown) => boolean = () => true,
  ) {
    this.s = {
      ctm: viewport,
      textMatrix: IDENTITY,
      x: 0,
      y: 0,
      lineX: 0,
      lineY: 0,
      font: null,
      fontSize: 0,
      charSpacing: 0,
      wordSpacing: 0,
      hScale: 1,
      rise: 0,
      leading: 0,
      mode: 0,
      color: '#000000',
    };
  }

  /**
   * Returns the letters of a `showText` step with the ones in `removed` replaced by pen moves of
   * the same length, or undefined when the step stays as it is.
   */
  step(
    fn: number,
    args: readonly unknown[] | null,
    removed?: RemovedGlyphs,
  ): unknown[] | undefined {
    const { ops, s } = this;
    const a = (args ?? []) as never[];
    switch (fn) {
      case ops.save:
        this.stack.push({ ...s });
        break;
      case ops.restore:
        this.s = this.stack.pop() ?? s;
        break;
      case ops.transform:
        s.ctm = multiply(s.ctm, a as unknown as Matrix);
        break;
      case ops.paintFormXObjectBegin:
        this.stack.push({ ...s });
        if (a[0]) s.ctm = multiply(s.ctm, a[0] as Matrix);
        break;
      case ops.beginGroup: {
        this.stack.push({ ...s });
        const matrix = (a[0] as { matrix?: Matrix } | undefined)?.matrix;
        if (matrix) s.ctm = multiply(s.ctm, matrix);
        break;
      }
      case ops.paintFormXObjectEnd:
      case ops.endGroup:
        this.s = this.stack.pop() ?? s;
        break;
      case ops.beginMarkedContent:
        this.marked.push(false);
        break;
      case ops.beginMarkedContentProps: {
        const isHidden = a[0] === 'OC' && !this.isLayerVisible(a[1]);
        this.marked.push(isHidden);
        if (isHidden) this.hidden++;
        break;
      }
      case ops.endMarkedContent:
        if (this.marked.pop()) this.hidden--;
        break;
      case ops.beginText:
        s.textMatrix = IDENTITY;
        s.x = s.lineX = s.y = s.lineY = 0;
        break;
      case ops.setTextMatrix:
        s.textMatrix = Array.from(a[0] as unknown as ArrayLike<number>) as unknown as Matrix;
        s.x = s.lineX = s.y = s.lineY = 0;
        break;
      case ops.setLeading:
        s.leading = -a[0]!;
        break;
      case ops.setLeadingMoveText:
        s.leading = a[1]!;
        this.move(a[0]!, a[1]!);
        break;
      case ops.moveText:
        this.move(a[0]!, a[1]!);
        break;
      case ops.nextLine:
        this.move(0, s.leading);
        break;
      case ops.setFont:
        this.setFont(a[0]!, a[1]!);
        break;
      case ops.setGState:
        for (const [key, value] of (a[0] ?? []) as [string, unknown][]) {
          if (key === 'Font') this.setFont(...(value as [string, number]));
        }
        break;
      case ops.setCharSpacing:
        s.charSpacing = a[0]!;
        break;
      case ops.setWordSpacing:
        s.wordSpacing = a[0]!;
        break;
      case ops.setHScale:
        s.hScale = a[0]! / 100;
        break;
      case ops.setTextRise:
        s.rise = a[0]!;
        break;
      case ops.setTextRenderingMode:
        s.mode = a[0]!;
        break;
      case ops.setFillRGBColor:
        s.color = typeof a[0] === 'string' ? a[0] : null;
        break;
      case ops.setFillTransparent:
      case ops.setFillColorN:
        s.color = null;
        break;
      case ops.showText:
        return this.showText(a[0] as unknown as PdfGlyph[], removed);
    }
    return undefined;
  }

  private move(x: number, y: number) {
    const { s } = this;
    s.x = s.lineX += x;
    s.y = s.lineY += y;
  }

  private setFont(id: string, size: number) {
    this.s.font = this.getFont(id);
    this.s.fontSize = size;
  }

  private showText(items: PdfGlyph[], removed?: RemovedGlyphs): unknown[] | undefined {
    const { s } = this;
    const step = this.steps++;
    const gone = removed?.get(step);
    const { font } = s;
    const size = Math.abs(s.fontSize);
    // Text set from top to bottom moves the other way; it can't become a field.
    if (!font || !size || font.vertical) return undefined;

    const toPage = multiply(s.ctm, s.textMatrix);
    const direction = s.fontSize < 0 ? -1 : 1;
    const scaleX = s.hScale * direction;
    const alongX = Math.hypot(toPage[0], toPage[1]);
    const angle = (Math.atan2(toPage[1] * direction, toPage[0] * direction) * 180) / Math.PI;
    const isInvisible = (s.mode & 3) === INVISIBLE_TEXT;
    const name = (font.name ?? '').replace(/^[A-Z]{6}\+/, '');
    const pageFont = {
      name,
      bold: !!(font.bold || font.black) || /bold|black|heavy|semibold/i.test(name),
      italic: !!font.italic || /italic|oblique/i.test(name),
      serif: font.fallbackName === 'serif',
    };

    let pen = 0;
    const out: PdfGlyph[] = [];
    items.forEach((item, index) => {
      if (item === null || typeof item === 'number') {
        pen -= ((item ?? 0) * size) / 1000;
        out.push(item);
        return;
      }
      const width = advance(item, s);
      const isGone = !!gone?.has(index);
      out.push(isGone ? (-width * 1000) / size : item);
      if (isInvisible) this.hasInvisibleText ||= item.unicode.trim() !== '';
      else if (!this.hidden) {
        const px = s.x + pen * scaleX;
        const py = s.y + s.rise;
        this.glyphs.push({
          text: item.unicode,
          step,
          index,
          x: toPage[0] * px + toPage[2] * py + toPage[4],
          y: toPage[1] * px + toPage[3] * py + toPage[5],
          width: Math.abs(width * s.hScale) * alongX,
          size: size * Math.hypot(toPage[2], toPage[3]),
          angle,
          color: s.color,
          font: pageFont,
        });
      }
      pen += width;
    });
    s.x += pen * scaleX;
    return gone ? [out] : undefined;
  }
}

/** Letters to leave out: step → places in the step. */
export type RemovedGlyphs = ReadonlyMap<number, ReadonlySet<number>>;
