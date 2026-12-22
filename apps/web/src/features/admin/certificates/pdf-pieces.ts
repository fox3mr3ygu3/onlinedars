import type { CertificateField } from '@onlinedars/shared';
import type { PageGlyph, RemovedGlyphs } from './pdf-text';

const PT_TO_MM = 25.4 / 72;

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Text on the certificate that can be clicked: a line, or the part of it that belongs together. */
export interface TextPiece {
  id: string;
  text: string;
  /** In mm from the top left corner of the page. */
  box: Box;
  baseline: number;
  /** pt */
  size: number;
  color: string | null;
  font: PageGlyph['font'];
  /** The letters that draw it: [drawing step, first, last]. */
  from: [number, number, number][];
  /** The same text, one piece per word. */
  words: TextPiece[];
}

interface Letter {
  text: string;
  glyph: PageGlyph | null;
  /** The same letter drawn again under it (a shadow or a fake bold). */
  copies: PageGlyph[];
}

const right = (g: PageGlyph) => g.x + g.width;
const isBlank = (g: PageGlyph) => g.text.trim() === '';

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

/** Letters drawn twice at nearly the same place become one; the last drawn is the visible one. */
function joinCopies(glyphs: PageGlyph[]): Letter[] {
  const letters: Letter[] = [];
  const byText = new Map<string, Letter[]>();
  for (const glyph of glyphs) {
    const same = byText.get(glyph.text) ?? [];
    const twin = same.find(({ glyph: g }) => {
      const near = glyph.size * 0.12;
      return Math.abs(g!.x - glyph.x) < near && Math.abs(g!.y - glyph.y) < near;
    });
    if (twin) {
      twin.copies.push(twin.glyph!);
      twin.glyph = glyph;
      continue;
    }
    const letter: Letter = { text: glyph.text, glyph, copies: [] };
    letters.push(letter);
    same.push(letter);
    byText.set(glyph.text, same);
  }
  return letters;
}

/** Letters that stand on the same baseline, left to right. */
function toRows(letters: Letter[]): Letter[][] {
  const rows: { y: number; size: number; letters: Letter[] }[] = [];
  const visible = letters.filter((l) => !isBlank(l.glyph!));
  const blank = letters.filter((l) => isBlank(l.glyph!));
  for (const letter of [...visible, ...blank]) {
    const g = letter.glyph!;
    const row = rows.find((r) => Math.abs(r.y - g.y) < Math.min(r.size, g.size) * 0.2);
    if (row) row.letters.push(letter);
    else if (!isBlank(g)) rows.push({ y: g.y, size: g.size, letters: [letter] });
  }
  return rows.map((r) => r.letters.sort((a, b) => a.glyph!.x - b.glyph!.x));
}

/** Cuts a row where there is a wide gap, and adds the spaces a PDF leaves out. */
function toLines(row: Letter[]): Letter[][] {
  const gaps: number[] = [];
  row.forEach((l, i) => {
    const before = row[i - 1];
    if (before && !isBlank(before.glyph!) && !isBlank(l.glyph!)) {
      gaps.push(l.glyph!.x - right(before.glyph!));
    }
  });
  // Spaced-out titles have a gap after every letter.
  const usual = Math.max(0, median(gaps));
  const lines: Letter[][] = [];
  let line: Letter[] = [];
  let last: PageGlyph | null = null;
  let spaces: Letter[] = [];
  for (const letter of row) {
    const g = letter.glyph!;
    if (isBlank(g)) {
      if (last) spaces.push(letter);
      continue;
    }
    if (last) {
      const gap = g.x - right(last);
      const size = Math.max(g.size, last.size);
      const isFar = gap > size + usual * 3;
      const isOtherText = Math.min(g.size, last.size) / size < 0.6;
      if (isFar || (isOtherText && gap > size * 0.3)) {
        lines.push(line);
        line = [];
      } else if (spaces.length > 0) {
        line.push(...spaces.map((s) => ({ ...s, text: ' ' })));
      } else if (gap > usual + size * 0.18) {
        line.push({ text: ' ', glyph: null, copies: [] });
      }
    }
    spaces = [];
    line.push(letter);
    last = g;
  }
  if (line.length > 0) lines.push(line);
  return lines;
}

const DATE =
  /\d{1,2}\s?[./-]\s?\d{1,2}\s?[./-]\s?\d{2,4}|(?:DD|KK|КК|ДД)[./-](?:MM|OO|ОО|ММ)[./-](?:YYYY|YY|ЙЙЙЙ|ГГГГ|ГГ)/i;
const HOURS = /\d{1,4}(?=\s*(?:academic|akademik|академ\S*)?\s*(?:soat|hour|hrs?\b|час|соат))/i;
const PLACEHOLDER = /\{\{?[^{}]+\}\}?|\[[^[\]]+\]|<[^<>]+>|«[^«»]+»/;
const LABEL = /^.{0,60}?(?:[:№]|\bN[o°]\.?(?=\s))\s*(?=\S)/;

/** Where a line is cut, so "Date: 01.01.2026" gives the date on its own. */
export function cutPoints(text: string): number[] {
  const cuts = new Set<number>();
  const label = LABEL.exec(text);
  if (label) cuts.add(label[0].length);
  for (const re of [DATE, HOURS, PLACEHOLDER]) {
    for (const m of text.matchAll(new RegExp(re.source, `${re.flags}g`))) {
      cuts.add(m.index);
      cuts.add(m.index + m[0].length);
    }
  }
  return [...cuts].filter((n) => n > 0 && n < text.length).sort((a, b) => a - b);
}

/** Parts of a line between the given places in its text; a ligature is never cut in two. */
function cut(line: Letter[], points: number[]): Letter[][] {
  const parts: Letter[][] = [[]];
  let at = 0;
  let next = 0;
  for (const letter of line) {
    while (next < points.length && at >= points[next]!) {
      next++;
      parts.push([]);
    }
    parts.at(-1)!.push(letter);
    at += letter.text.length;
  }
  return parts;
}

function trim(part: Letter[]): Letter[] {
  const isSpace = (l: Letter | undefined) => !!l && l.text.trim() === '';
  let start = 0;
  let end = part.length;
  while (start < end && isSpace(part[start])) start++;
  while (end > start && isSpace(part[end - 1])) end--;
  return part.slice(start, end);
}

function toRanges(glyphs: PageGlyph[]): TextPiece['from'] {
  const sorted = [...glyphs].sort((a, b) => a.step - b.step || a.index - b.index);
  const ranges: TextPiece['from'] = [];
  for (const { step, index } of sorted) {
    const last = ranges.at(-1);
    if (last && last[0] === step && index <= last[2] + 1) last[2] = index;
    else ranges.push([step, index, index]);
  }
  return ranges;
}

function toPiece(part: Letter[], mm: number): Omit<TextPiece, 'id' | 'words'> | null {
  const letters = trim(part);
  const seen = letters.flatMap((l) => (l.glyph && l.text.trim() ? [l.glyph] : []));
  if (seen.length === 0) return null;
  const size = Math.max(...seen.map((g) => g.size));
  const main = seen.find((g) => g.size === size)!;
  const x = Math.min(...seen.map((g) => g.x));
  const width = Math.max(...seen.map(right)) - x;
  return {
    text: letters
      .map((l) => l.text)
      .join('')
      .replace(/\s+/g, ' '),
    box: {
      x: x * mm,
      y: (main.y - size * 0.95) * mm,
      width: width * mm,
      height: size * 1.2 * mm,
    },
    baseline: main.y * mm,
    size: (size * mm) / PT_TO_MM,
    color: main.color,
    font: main.font,
    from: toRanges(letters.flatMap((l) => [...(l.glyph ? [l.glyph] : []), ...l.copies])),
  };
}

/**
 * Groups the letters of a page into the pieces an admin sees as one text. `scale` is the page's
 * size in the layout divided by its size in the PDF (1 unless the page is unusually big or small).
 */
export function groupText(
  glyphs: PageGlyph[],
  page: { width: number; height: number },
  scale = 1,
): TextPiece[] {
  const mm = PT_TO_MM * scale;
  const usable = glyphs.filter(
    (g) =>
      Math.abs(g.angle) < 1 &&
      g.text !== '' &&
      g.size * mm > 0.5 &&
      right(g) > 0 &&
      g.x * mm < page.width &&
      g.y > 0 &&
      (g.y - g.size) * mm < page.height,
  );
  const pieces: TextPiece[] = [];
  for (const row of toRows(joinCopies(usable))) {
    for (const line of toLines(row)) {
      const text = line.map((l) => l.text).join('');
      for (const part of cut(line, cutPoints(text))) {
        const piece = toPiece(part, mm);
        if (!piece) continue;
        const id = `t${pieces.length}`;
        const inner = part.map((l) => l.text).join('');
        const spaces = [...inner.matchAll(/\s+/g)].map((m) => m.index + m[0].length);
        const words = cut(part, spaces).flatMap((word, i) => {
          const w = toPiece(word, mm);
          return w ? [{ ...w, id: `${id}.${i}`, words: [] }] : [];
        });
        pieces.push({ ...piece, id, words });
      }
    }
  }
  return pieces.sort((a, b) => a.baseline - b.baseline || a.box.x - b.box.x);
}

/** Several pieces or words as one: a name written on two lines, or joined by hand. */
export function mergePieces(pieces: TextPiece[]): TextPiece | null {
  const first = [...pieces].sort((a, b) => a.baseline - b.baseline || a.box.x - b.box.x)[0];
  if (!first) return null;
  if (pieces.length === 1) return first;
  const x = Math.min(...pieces.map((p) => p.box.x));
  const y = Math.min(...pieces.map((p) => p.box.y));
  return {
    ...first,
    id: pieces.map((p) => p.id).join('+'),
    text: pieces.map((p) => p.text).join(' '),
    box: {
      x,
      y,
      width: Math.max(...pieces.map((p) => p.box.x + p.box.width)) - x,
      height: Math.max(...pieces.map((p) => p.box.y + p.box.height)) - y,
    },
    from: pieces.flatMap((p) => p.from),
    words: pieces.flatMap((p) => p.words),
  };
}

/** The letters all fields together took the place of. */
export function removedGlyphs(fields: Pick<CertificateField, 'from'>[]): RemovedGlyphs {
  const removed = new Map<number, Set<number>>();
  for (const [step, first, last] of fields.flatMap((f) => f.from ?? [])) {
    const set = removed.get(step) ?? new Set<number>();
    // The numbers were saved earlier: a broken one must not hang the browser.
    for (let i = first; i <= Math.min(last, first + 5000); i++) set.add(i);
    removed.set(step, set);
  }
  return removed;
}

/** Is any letter of the piece already replaced by a field? */
export function isTaken(piece: Pick<TextPiece, 'from'>, removed: RemovedGlyphs): boolean {
  return piece.from.some(([step, first, last]) => {
    const set = removed.get(step);
    if (!set) return false;
    for (let i = first; i <= last; i++) if (set.has(i)) return true;
    return false;
  });
}
