import { describe, expect, it } from 'vitest';
import { CERTIFICATE_FIT_SCRIPT, fitCertificateText } from './certificate-fit';

/** A box whose letters are all half as wide as they are high (1 pt = 1 unit). */
function box(text: string, normal: number, width: number, height: number) {
  const size = () => parseFloat(inner.style.fontSize);
  const lines = () => {
    const widths: number[] = [];
    let line = 0;
    for (const word of text.split(' ')) {
      const w = word.length * size() * 0.5;
      const space = size() * 0.5;
      if (line && line + space + w > width) {
        widths.push(line);
        line = w;
      } else line = line ? line + space + w : w;
    }
    return [...widths, line];
  };
  const inner = {
    style: { fontSize: '', overflow: '' },
    getBoundingClientRect: () => ({ width, height: lines().length * size() * 1.2 }),
    ownerDocument: {
      createRange: () => ({
        selectNodeContents: () => undefined,
        getBoundingClientRect: () => ({ width: Math.max(...lines()), height: 0 }),
      }),
    },
  };
  return {
    dataset: { fit: String(normal) },
    firstElementChild: inner,
    getBoundingClientRect: () => ({ width, height }),
    style: { overflow: '' },
    lines,
    size,
  };
}
type FitBox = ReturnType<typeof box>;
const fit = (...boxes: FitBox[]) => fitCertificateText({ querySelectorAll: () => boxes });

describe('fitting text into its box', () => {
  it('text that fits keeps its normal size', () => {
    const b = box('Ali Valiyev', 20, 200, 24);
    expect(fit(b)).toEqual([20]);
    expect(b.lines()).toHaveLength(1);
  });

  it('uses a second line before it gets smaller', () => {
    const b = box('Abdurahmonova Muhabbatxon', 20, 200, 48);
    expect(fit(b)).toEqual([20]);
    expect(b.lines()).toHaveLength(2);
  });

  it('shrinks when there is no room for a second line', () => {
    const b = box('Abdurahmonova Muhabbatxon', 20, 200, 24);
    const [size] = fit(b);
    expect(size).toBeLessThan(20);
    expect(size).toBeGreaterThan(14);
    expect(b.lines()).toHaveLength(1);
    expect(Math.max(...b.lines())).toBeLessThanOrEqual(200 * 1.002);
  });

  it('120 letters and one very long word stay inside the box', () => {
    for (const text of ['Muhammadjon '.repeat(10).trim(), 'x'.repeat(120)]) {
      const b = box(text, 28, 240, 24);
      const [size] = fit(b);
      expect(b.size()).toBe(size);
      expect(Math.max(...b.lines())).toBeLessThanOrEqual(240 * 1.002);
      expect(b.lines().length * size! * 1.2).toBeLessThanOrEqual(24 * 1.005);
      expect(b.style.overflow).toBe('visible');
    }
  });

  it('what can not fit even in the smallest print is cut off at the box', () => {
    const b = box('x'.repeat(300), 28, 50, 10);
    expect(fit(b)).toEqual([3]);
    expect(b.style.overflow).toBe('hidden');
  });

  it('each box is fitted on its own', () => {
    expect(fit(box('a', 20, 100, 30), box('x'.repeat(40), 20, 100, 30))).toEqual([20, 5]);
  });

  it('the script for the printed page is complete: it uses nothing from outside', () => {
    const inside = /return \(([\s\S]*)\)\(document\);/.exec(CERTIFICATE_FIT_SCRIPT)![1]!;
    const alone = new Function(`return (${inside})`)() as typeof fitCertificateText;
    const b = box('x'.repeat(40), 20, 100, 30);
    expect(alone({ querySelectorAll: () => [b] })).toEqual([5]);
  });
});
