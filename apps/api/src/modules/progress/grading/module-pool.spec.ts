import { MAX_QUESTIONS_PER_PRACTICE } from '@onlinedars/shared';
import { describe, expect, it } from 'vitest';
import { drawCount, drawFromPool, drawSeed, testQuestionsFor } from './module-pool';
import { seededRand } from './public-question';

const SECRET = 'test-secret';
const q = (id: string) => ({ id });
const pool = Array.from({ length: 30 }, (_, i) => q(`lq${String(i).padStart(2, '0')}`));
const own = [q('own1'), q('own2')];

const draw = (over: Partial<Parameters<typeof testQuestionsFor>[0]> = {}) =>
  testQuestionsFor(
    { practiceId: 'p1', userId: 'u1', tries: 0, own, pool, randomQuestionCount: 5, ...over },
    SECRET,
  ).map((x) => x.id);

describe('drawCount', () => {
  it.each([
    [5, 30, 0, 5],
    [5, 3, 0, 3],
    [0, 30, 0, 0],
    [5, 0, 0, 0],
    [200, 300, 10, MAX_QUESTIONS_PER_PRACTICE - 10],
    [5, 30, MAX_QUESTIONS_PER_PRACTICE, 0],
  ])('count %d, pool %d, own %d → %d', (count, poolSize, ownCount, expected) => {
    expect(drawCount(count, poolSize, ownCount)).toBe(expected);
  });
});

describe('drawFromPool', () => {
  it('does not depend on the order the pool arrives in', () => {
    const a = drawFromPool(pool, 5, seededRand('s', SECRET));
    const b = drawFromPool([...pool].reverse(), 5, seededRand('s', SECRET));
    expect(a).toEqual(b);
  });

  it('never returns more than the pool, nor duplicates', () => {
    const all = drawFromPool(pool.slice(0, 4), 10, seededRand('s', SECRET));
    expect(all).toHaveLength(4);
    expect(new Set(all.map((x) => x.id)).size).toBe(4);
    expect(drawFromPool([], 3, seededRand('s', SECRET))).toEqual([]);
    expect(drawFromPool(pool, 0, seededRand('s', SECRET))).toEqual([]);
  });
});

describe('testQuestionsFor (one student, one try)', () => {
  it('always includes every own question, then the drawn ones', () => {
    const ids = draw();
    expect(ids.slice(0, 2)).toEqual(['own1', 'own2']);
    expect(ids).toHaveLength(7);
    for (const id of ids.slice(2)) expect(id).toMatch(/^lq/);
  });

  it('is stable for the same student and try (serving = grading)', () => {
    expect(draw()).toEqual(draw());
  });

  it('differs between students and between tries', () => {
    const base = draw().join();
    const others = [draw({ userId: 'u2' }), draw({ tries: 1 }), draw({ practiceId: 'p2' })];
    // 5 of 30: a collision is possible in principle but not for these fixed seeds.
    for (const o of others) expect(o.join()).not.toBe(base);
  });

  it('uses the documented seed', () => {
    expect(drawSeed('p1', 'u1', 2)).toBe('modpool:p1:u1:2');
  });

  it('never draws one of its own questions again', () => {
    const mixed = [...pool, q('own1')];
    for (let tries = 0; tries < 20; tries++) {
      const ids = draw({ pool: mixed, randomQuestionCount: 31, tries });
      expect(ids.filter((id) => id === 'own1')).toHaveLength(1);
      expect(ids).toHaveLength(32);
    }
  });

  it('a fully random test: no own questions', () => {
    const ids = draw({ own: [], randomQuestionCount: 4 });
    expect(ids).toHaveLength(4);
  });

  it('draws nothing when switched off or the pool is empty', () => {
    expect(draw({ randomQuestionCount: 0 })).toEqual(['own1', 'own2']);
    expect(draw({ pool: [] })).toEqual(['own1', 'own2']);
  });
});
