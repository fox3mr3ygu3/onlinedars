import { describe, expect, it } from 'vitest';
import { linkedVisibleWhere, modulePoolWhere, pickRandom } from './module-pool';
import { seededRand } from './public-question';

const ids = Array.from({ length: 30 }, (_, i) => `lq${String(i).padStart(2, '0')}`);

describe('pickRandom (auto-create test)', () => {
  it('picks the asked number, without duplicates, only from the given ids', () => {
    const picked = pickRandom(ids, 5);
    expect(picked).toHaveLength(5);
    expect(new Set(picked).size).toBe(5);
    expect(picked.every((id) => ids.includes(id))).toBe(true);
  });

  it('never more than there are; nothing for 0 or an empty pool', () => {
    expect(pickRandom(ids.slice(0, 3), 10)).toHaveLength(3);
    expect(pickRandom(ids, 0)).toEqual([]);
    expect(pickRandom([], 5)).toEqual([]);
  });

  it('with the same random source, does not depend on the order the ids arrive in', () => {
    const rand = () => seededRand('seed', 'secret');
    expect(pickRandom([...ids].reverse(), 6, rand())).toEqual(pickRandom(ids, 6, rand()));
  });

  it('is really random between calls', () => {
    const draws = new Set(Array.from({ length: 10 }, () => pickRandom(ids, 5).join()));
    expect(draws.size).toBeGreaterThan(1);
  });
});

describe('pool filters', () => {
  it('picks from the published lessons of the module', () => {
    expect(modulePoolWhere('m1')).toEqual({
      practice: { lesson: { moduleId: 'm1', isPublished: true } },
    });
  });

  it('students get linked questions of published lessons only', () => {
    expect(linkedVisibleWhere).toEqual({
      question: { practice: { lesson: { isPublished: true } } },
    });
  });
});
