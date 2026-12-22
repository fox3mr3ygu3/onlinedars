import {
  CERTIFICATE_FONT_LIST,
  CERTIFICATE_LINE_HEIGHT,
  CERTIFICATE_QR_MIN_MM,
  type CertificateField,
  certificateFieldId,
  type CertificateFontId,
  type CertificateLayout,
  closestCertificateFont,
} from '@onlinedars/shared';
import type { Box, TextPiece } from './pdf-pieces';

type Page = CertificateLayout['page'];
export const PT_TO_MM = 25.4 / 72;
/** Space kept between a field and the text next to it, and to the edge of the page. */
const GAP_MM = 1;
const MARGIN = 0.05;
const MAX_LINES = 2;

export const round = (n: number) => Math.round(n * 10) / 10;
const clamp = (n: number, min: number, max: number) =>
  Math.min(Math.max(n, min), Math.max(min, max));

const PX_TO_PT = 72 / 96;
/**
 * From the middle of a line of text down to its baseline, in mm, the way Chrome lays it out: the
 * font's ascent and descent and the space above the line are whole pixels. Without this, a date
 * stands visibly higher than the label before it.
 */
export function baselineOffset(font: CertificateFontId, sizePt: number): number {
  const { ascent, descent } = CERTIFICATE_FONT_LIST[font];
  const px = sizePt / PX_TO_PT;
  const line = px * CERTIFICATE_LINE_HEIGHT;
  const up = Math.round(ascent * px);
  const down = Math.round(descent * px);
  const baseline = Math.floor((line - up - down) / 2) + up;
  return (baseline - line / 2) * PX_TO_PT * PT_TO_MM;
}

export function boxOf(f: CertificateField): Box {
  const oneLine = f.fontSize * PT_TO_MM * CERTIFICATE_LINE_HEIGHT;
  return {
    x: f.x,
    y: f.y,
    width: f.width,
    height: f.key === 'qrCode' ? f.width : (f.height ?? oneLine),
  };
}

export function overlaps(a: Box, b: Box, tolerance = 0.5): boolean {
  return (
    a.x + a.width > b.x + tolerance &&
    b.x + b.width > a.x + tolerance &&
    a.y + a.height > b.y + tolerance &&
    b.y + b.height > a.y + tolerance
  );
}

/** How the text stands on the page: in the middle, or at the left or right edge. */
export function alignmentOf(
  piece: TextPiece,
  others: TextPiece[],
  page: Page,
): CertificateField['align'] {
  const { box } = piece;
  const middle = box.x + box.width / 2;
  if (Math.abs(middle - page.width / 2) < page.width * 0.02) return 'center';
  // Under or over other text with the same middle or the same edge, like a signature block.
  const near = others.filter(
    (o) => o.id !== piece.id && Math.abs(o.baseline - piece.baseline) < piece.box.height * 4,
  );
  const same = (a: number, b: number) => Math.abs(a - b) < page.width * 0.004;
  const below = near.filter((o) => Math.abs(o.baseline - piece.baseline) > 1);
  if (below.some((o) => same(o.box.x, box.x))) return 'left';
  if (below.some((o) => same(o.box.x + o.box.width, box.x + box.width))) return 'right';
  if (below.some((o) => same(o.box.x + o.box.width / 2, middle))) return 'center';
  const isAfterLabel = near.some(
    (o) =>
      Math.abs(o.baseline - piece.baseline) <= 1 &&
      o.box.x < box.x &&
      box.x - o.box.x - o.box.width < 8,
  );
  return !isAfterLabel && box.x + box.width > page.width * 0.85 ? 'right' : 'left';
}

/**
 * The room a text may grow into: sideways up to its neighbours, and up and down for a second line.
 * `shared` neighbours become fields too, so each takes half of the space between them.
 */
export function roomFor(
  text: Box,
  align: CertificateField['align'],
  neighbours: { box: Box; shared: boolean }[],
  page: Page,
): Box {
  const middleY = text.y + text.height / 2;
  let left = page.width * MARGIN;
  let right = page.width * (1 - MARGIN);
  const textRight = text.x + text.width;
  for (const { box, shared } of neighbours) {
    if (box.y >= text.y + text.height - 0.3 || box.y + box.height <= text.y + 0.3) continue;
    const boxRight = box.x + box.width;
    if (box.x + box.width / 2 < text.x + text.width / 2) {
      left = Math.max(left, shared ? (boxRight + text.x) / 2 : boxRight + GAP_MM);
    } else {
      right = Math.min(right, shared ? (box.x + textRight) / 2 : box.x - GAP_MM);
    }
  }
  left = Math.min(left, text.x);
  right = Math.max(right, textRight);
  if (align === 'left') left = text.x;
  if (align === 'right') right = textRight;
  if (align === 'center') {
    const middle = text.x + text.width / 2;
    const half = Math.max(Math.min(middle - left, right - middle), text.width / 2);
    left = middle - half;
    right = middle + half;
  }

  // Up and down by the same amount, so one line stays exactly where the old text was.
  let half = Math.min((text.height * MAX_LINES) / 2, middleY, page.height - middleY);
  for (const { box, shared } of neighbours) {
    if (box.x >= right - 0.3 || box.x + box.width <= left + 0.3) continue;
    const space =
      box.y + box.height / 2 < middleY ? middleY - (box.y + box.height) : box.y - middleY;
    const own = text.height / 2;
    half = Math.min(half, shared ? (space + own) / 2 : space - GAP_MM / 2);
  }
  half = Math.max(half, text.height / 2);
  return { x: left, y: middleY - half, width: right - left, height: half * 2 };
}

const isSolidColor = (c: string | null): c is string => !!c && /^#[0-9a-f]{6}$/i.test(c);

/** Puts a field where the text was, in the same size, colour, alignment and the closest font. */
export function fieldFromText(
  base: Pick<CertificateField, 'key' | 'id' | 'text'>,
  piece: TextPiece,
  all: TextPiece[],
  shared: ReadonlySet<string>,
  fields: CertificateField[],
  page: Page,
): CertificateField {
  if (base.key === 'qrCode') {
    const size = Math.max(
      CERTIFICATE_QR_MIN_MM,
      round(Math.max(piece.box.width, piece.box.height)),
    );
    const { x, y, width, height } = piece.box;
    return {
      ...qrField(x + width / 2 - size / 2, y + height / 2 - size / 2, size, page),
      from: piece.from,
    };
  }
  const font = closestCertificateFont(piece.font.name, piece.font.serif);
  const fontSize = clamp(round(piece.size), 4, 200);
  const height = fontSize * PT_TO_MM * CERTIFICATE_LINE_HEIGHT;
  const middle = piece.baseline - baselineOffset(font, fontSize);
  const isOwnLetter = (o: TextPiece) =>
    o.from.some(([s, a, b]) => piece.from.some(([ps, pa, pb]) => ps === s && a <= pb && b >= pa));
  const others = all.filter((o) => !isOwnLetter(o));
  const id = certificateFieldId(base);
  const align = alignmentOf(piece, others, page);
  const room = roomFor(
    { x: piece.box.x, y: middle - height / 2, width: piece.box.width, height },
    align,
    [
      ...others.map((o) => ({ box: o.box, shared: shared.has(o.id) })),
      ...fields
        .filter((f) => certificateFieldId(f) !== id)
        .map((f) => ({ box: boxOf(f), shared: false })),
    ],
    page,
  );
  return {
    ...base,
    ...fitToPage(room, page),
    fontSize,
    font,
    align,
    bold: piece.font.bold && !CERTIFICATE_FONT_LIST[font].isScript,
    ...(piece.font.italic && !CERTIFICATE_FONT_LIST[font].isScript && { italic: true }),
    uppercase: isShouted(piece.text),
    color: isSolidColor(piece.color) ? piece.color : '#111111',
    from: piece.from,
  };
}

/** "STUDENT NAME" was written in capitals on purpose. "Ф.И.О." or "01.01.2026" was not. */
const isShouted = (text: string) => /\p{Lu}{3}/u.test(text) && text === text.toUpperCase();

function fitToPage(box: Box, page: Page): Box {
  const x = round(clamp(box.x, 0, page.width));
  const y = round(clamp(box.y, 0, page.height));
  return {
    x,
    y,
    width: round(clamp(box.width, 5, Math.floor((page.width - x) * 10) / 10)),
    height: round(clamp(box.height, 2, Math.floor((page.height - y) * 10) / 10)),
  };
}

export function qrField(x: number, y: number, size: number, page: Page): CertificateField {
  const width = round(clamp(size, CERTIFICATE_QR_MIN_MM, Math.min(page.width, page.height)));
  return {
    key: 'qrCode',
    x: round(clamp(x, 0, page.width - width)),
    y: round(clamp(y, 0, page.height - width)),
    width,
    fontSize: 12,
    align: 'center',
    bold: false,
    uppercase: false,
    color: '#111111',
  };
}

/** Puts a field into an area the admin marked by hand; a mere click gives a usual size. */
export function fieldFromArea(
  base: Pick<CertificateField, 'key' | 'id' | 'text'>,
  area: Box,
  previous: CertificateField | undefined,
  page: Page,
): CertificateField {
  const isClick = area.width < 3 || area.height < 2;
  if (base.key === 'qrCode') {
    const size = isClick
      ? Math.min(page.width, page.height) * 0.14
      : Math.min(area.width, area.height);
    const at = isClick ? Math.max(size, CERTIFICATE_QR_MIN_MM) / 2 : 0;
    return qrField(area.x - at, area.y - at, size, page);
  }
  const width = isClick ? page.width * 0.4 : area.width;
  const height = isClick ? 12 : area.height;
  const box = fitToPage(
    isClick ? { x: area.x - width / 2, y: area.y - height / 2, width, height } : area,
    page,
  );
  const style = previous ?? {
    font: 'times' as const,
    align: 'center' as const,
    bold: base.key === 'fullName',
    uppercase: false,
    color: '#111111',
  };
  // One line that fills the marked height; a big area is not a wish for giant letters.
  const fontSize = clamp(
    round(box.height / PT_TO_MM / CERTIFICATE_LINE_HEIGHT),
    6,
    base.key === 'fullName' ? 32 : 20,
  );
  const { from: _from, ...rest } = { from: undefined, ...style };
  return { ...rest, ...base, ...box, fontSize };
}

/**
 * A new box that replaces no text of the design, in the free place closest to the middle.
 * On a full page it goes where it covers the fewest others.
 */
export function newBox(
  base: Pick<CertificateField, 'key' | 'id' | 'text'>,
  taken: Box[],
  page: Page,
): CertificateField {
  const middle = { x: page.width / 2, y: page.height / 2, width: 0, height: 0 };
  const field = fieldFromArea(base, middle, undefined, page);
  const box = boxOf(field);
  const steps = (length: number, size: number) => {
    const from = length * MARGIN;
    const room = length - from * 2 - size;
    return Array.from({ length: 25 }, (_, i) => from + (room * i) / 24);
  };
  let best = { covered: Infinity, away: Infinity, x: box.x, y: box.y };
  for (const x of steps(page.width, box.width)) {
    for (const y of steps(page.height, box.height)) {
      const covered = taken.filter((t) => overlaps({ ...box, x, y }, t)).length;
      const away = Math.hypot(x - box.x, y - box.y);
      if (covered < best.covered || (covered === best.covered && away < best.away)) {
        best = { covered, away, x, y };
      }
    }
  }
  return moveField(field, best.x, best.y, page, true);
}

/** Keeps a moved field on the page; it jumps onto the middle of the page when close to it. */
export function moveField(
  field: CertificateField,
  x: number,
  y: number,
  page: Page,
  snap = false,
): CertificateField {
  const middle = (page.width - field.width) / 2;
  const left = snap && Math.abs(x - middle) < 1.5 ? middle : x;
  const height = field.key === 'qrCode' ? field.width : (field.height ?? field.fontSize * PT_TO_MM);
  return {
    ...field,
    x: round(clamp(left, 0, page.width - field.width)),
    y: round(clamp(y, 0, page.height - height)),
  };
}

/** Changes the size of a field's box; the QR code stays square. */
export function resizeField(
  field: CertificateField,
  width: number,
  height: number,
  page: Page,
): CertificateField {
  if (field.key === 'qrCode') {
    const max = Math.min(page.width - field.x, page.height - field.y);
    return { ...field, width: round(clamp(Math.max(width, height), CERTIFICATE_QR_MIN_MM, max)) };
  }
  return {
    ...field,
    width: round(clamp(width, 5, page.width - field.x)),
    height: round(clamp(height, 2, page.height - field.y)),
  };
}
