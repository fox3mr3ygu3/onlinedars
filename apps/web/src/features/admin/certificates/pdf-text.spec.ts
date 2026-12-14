import { describe, expect, it } from 'vitest';
import { groupText, isTaken, mergePieces, removedGlyphs } from './pdf-pieces';
import { type PageGlyph, type PdfFont, TextCollector } from './pdf-text';

const OPS = Object.fromEntries(
  [
    'save',
    'restore',
    'transform',
    'beginText',
    'setTextMatrix',
    'moveText',
    'setLeading',
    'setLeadingMoveText',
    'nextLine',
    'setFont',
    'setGState',
    'setCharSpacing',
    'setWordSpacing',
    'setHScale',
    'setTextRise',
    'setTextRenderingMode',
    'setFillRGBColor',
    'setFillTransparent',
    'setFillColorN',
    'showText',
    'paintFormXObjectBegin',
    'paintFormXObjectEnd',
    'beginGroup',
    'endGroup',
    'beginMarkedContent',
    'beginMarkedContentProps',
    'endMarkedContent',
  ].map((name, i) => [name, i + 1]),
);
const FONTS: Record<string, PdfFont> = {
  f1: { name: 'ABCDEF+Cambria-Bold', bold: true, fallbackName: 'serif' },
};
// pdf.js gives the page with the origin at the top left: A4 landscape in pt.
const VIEWPORT = [1, 0, 0, -1, 0, 595] as const;
const A4 = { width: 297, height: 210 };

const letters = (text: string) =>
  [...text].map((unicode) => ({ unicode, width: 500, isSpace: unicode === ' ' }));

type Step = [name: string, ...args: unknown[]];
function run(steps: Step[], removed?: Parameters<TextCollector['step']>[2]) {
  const c = new TextCollector(
    OPS,
    VIEWPORT,
    (id) => FONTS[id] ?? null,
    (group) => group !== 'hidden',
  );
  const changed = steps.map(([name, ...args]) => c.step(OPS[name]!, args, removed));
  return { c, changed };
}
const start: Step[] = [
  ['beginText'],
  ['setFont', 'f1', 20],
  ['setFillRGBColor', '#112233'],
  ['setTextMatrix', [1, 0, 0, 1, 100, 400]],
];
const textOf = (glyphs: PageGlyph[]) => glyphs.map((g) => g.text).join('');

describe('reading the letters of a page', () => {
  it('knows place, size, colour and font of each letter', () => {
    const { c } = run([...start, ['showText', letters('Ali')]]);
    expect(c.glyphs[1]).toMatchObject({
      text: 'l',
      step: 0,
      index: 1,
      x: 110,
      y: 195,
      width: 10,
      size: 20,
      angle: 0,
      color: '#112233',
      font: { name: 'Cambria-Bold', bold: true, italic: false, serif: true },
    });
  });

  it('follows scaling, forms, spacing and saved states', () => {
    const { c } = run([
      ['save'],
      ['transform', 2, 0, 0, 2, 0, 0],
      ['paintFormXObjectBegin', [1, 0, 0, 1, 10, 0], null],
      ['beginText'],
      ['setFont', 'f1', 10],
      ['setCharSpacing', 1],
      ['moveText', 5, 100],
      ['showText', letters('ab')],
      ['paintFormXObjectEnd'],
      ['restore'],
    ]);
    expect(c.glyphs.map((g) => [g.x, g.y, g.size])).toEqual([
      [30, 395, 20],
      [42, 395, 20],
    ]);
  });

  it('leaves out hidden layers and invisible text, and says there was some', () => {
    const { c } = run([
      ['beginMarkedContentProps', 'OC', 'hidden'],
      ...start,
      ['showText', letters('layer')],
      ['endMarkedContent'],
      ['setTextRenderingMode', 3],
      ['showText', letters('scan')],
    ]);
    expect(c.glyphs).toEqual([]);
    expect(c.hasInvisibleText).toBe(true);
  });

  it('gradient text has no colour of its own', () => {
    const { c } = run([...start, ['setFillColorN', 'pattern'], ['showText', letters('a')]]);
    expect(c.glyphs[0]!.color).toBeNull();
  });
});

describe('taking letters out', () => {
  it('replaces them with moves of the same length, so the rest stays in place', () => {
    const steps: Step[] = [
      ...start,
      ['showText', [...letters('ab'), -50, ...letters('c')]],
      ['showText', letters('d')],
    ];
    const before = run(steps).c.glyphs;
    const { changed, c } = run(steps, new Map([[0, new Set([1])]]));
    const [items] = changed[start.length] as [unknown[]];
    expect(items).toEqual([letters('a')[0], -500, -50, letters('c')[0]]);
    expect(changed.at(-1)).toBeUndefined();
    expect(c.glyphs).toEqual(before);

    // Drawn again from the changed steps, every other letter stands where it was.
    const after = run([...start, ['showText', items], ['showText', letters('d')]]).c.glyphs;
    expect(textOf(after)).toBe('acd');
    expect(after.map((g) => g.x)).toEqual(before.filter((g) => g.text !== 'b').map((g) => g.x));
  });
});

/** Letters on one line as a PDF would draw them; each part is a drawing step. */
function line(
  parts: { text: string; x: number; y?: number; size?: number; spacing?: number }[],
  from = 0,
): PageGlyph[] {
  return parts.flatMap(({ text, x, y = 100, size = 10, spacing = 0 }, p) =>
    [...text].map((ch, index) => ({
      text: ch,
      step: from + p,
      index,
      x: x + index * (size * 0.5 + spacing),
      y,
      width: size * 0.5,
      size,
      angle: 0,
      color: '#000000',
      font: { name: 'Arial', bold: false, italic: false, serif: false },
    })),
  );
}
const texts = (glyphs: PageGlyph[]) => groupText(glyphs, A4).map((p) => p.text);

describe('grouping letters into lines', () => {
  it('joins the pieces of one line and adds the missing space', () => {
    expect(
      texts(
        line([
          { text: 'Stu', x: 100 },
          { text: 'dent', x: 115 },
          { text: 'Name', x: 138 },
        ]),
      ),
    ).toEqual(['Student Name']);
  });

  it('a letter in its own step each, and a spaced-out title, stay one text', () => {
    const single = line([...'CERT'].map((text, i) => ({ text, x: 100 + i * 5 })));
    expect(texts(single)).toEqual(['CERT']);
    expect(texts(line([{ text: 'SERTIFIKAT', x: 100, spacing: 6 }]))).toEqual(['SERTIFIKAT']);
  });

  it('splits far apart texts, other lines, and a label from its value', () => {
    expect(
      texts([
        ...line([
          { text: 'Sana: 01.01.2026', x: 50 },
          { text: 'Soat: 72', x: 250 },
        ]),
        ...line([{ text: 'Kurs nomi', x: 50, y: 130 }], 2),
      ]),
    ).toEqual(['Sana:', '01.01.2026', 'Soat:', '72', 'Kurs nomi']);
  });

  it('a shadow under a text belongs to it', () => {
    const glyphs = [
      ...line([{ text: 'Ali', x: 100 }]),
      ...line([{ text: 'Ali', x: 100.5, y: 100.5 }], 1),
    ];
    const pieces = groupText(glyphs, A4);
    expect(pieces).toHaveLength(1);
    expect(pieces[0]!.from).toEqual([
      [0, 0, 2],
      [1, 0, 2],
    ]);
  });

  it('turned text and text outside the page can not be clicked', () => {
    const turned = line([{ text: 'x', x: 10 }]).map((g) => ({ ...g, angle: 90 }));
    expect(texts([...turned, ...line([{ text: 'y', x: 2000 }])])).toEqual([]);
  });

  it('words can be taken one by one or joined', () => {
    const [piece] = groupText(line([{ text: 'berildi Ism Familiya ga', x: 100 }]), A4);
    const [, ism, familiya] = piece!.words;
    expect(piece!.words.map((w) => w.text)).toEqual(['berildi', 'Ism', 'Familiya', 'ga']);
    const merged = mergePieces([familiya!, ism!])!;
    expect(merged.text).toBe('Familiya Ism');
    const removed = removedGlyphs([{ from: merged.from }]);
    expect(isTaken(ism!, removed)).toBe(true);
    expect(isTaken(piece!.words[0]!, removed)).toBe(false);
  });
});
