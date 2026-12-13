import { describe, expect, it } from 'vitest';
import type { AdminModule } from '@/lib/api/admin/types';
import {
  moveLessonInModules,
  patchLessons,
  sortByName,
  titleFromFileName,
  uploadKind,
} from './programModel';

const lesson = (id: string, moduleId: string, position: number) => ({ id, moduleId, position });
const modules = [
  { id: 'm1', lessons: [lesson('a', 'm1', 1), lesson('b', 'm1', 2)] },
  { id: 'm2', lessons: [lesson('c', 'm2', 1)] },
  { id: 'm3', lessons: [] },
] as unknown as AdminModule[];
const ids = (list: AdminModule[]) => list.map((m) => m.lessons!.map((l) => l.id).join(''));

describe('titleFromFileName', () => {
  it.each([
    ['Kirish.mp4', 'Kirish'],
    ['01 - Kirish.mp4', 'Kirish'],
    ['2. Asosiy_tushunchalar.webm', 'Asosiy tushunchalar'],
    ['1.2 Formulalar.mp4', '1.2 Formulalar'],
    ['10 ta maslahat.mp4', '10 ta maslahat'],
    ['2026.mp4', '2026'],
    ['1.mp4', 'Yangi dars'],
  ])('%s → %s', (name, title) => {
    expect(titleFromFileName(name, 'Yangi dars')).toBe(title);
  });
});

it('sortByName orders numbers the way people do', () => {
  const names = ['10.mp4', '2.mp4', '1.mp4'].map((name) => ({ name }));
  expect(sortByName(names).map((f) => f.name)).toEqual(['1.mp4', '2.mp4', '10.mp4']);
});

it.each([
  ['a.mp4', 'video/mp4', 'VIDEO'],
  ['a.PNG', 'image/png', 'IMAGE'],
  ['a.pdf', 'application/pdf', 'FILE'],
  ['a.pptx', '', 'FILE'], // no Office on the PC: the browser does not know the type
  ['a.zip', 'application/x-zip-compressed', 'FILE'],
  ['a.mov', 'video/quicktime', null],
  ['a.exe', 'application/x-msdownload', null],
])('uploadKind %s (%s) → %s', (name, type, kind) => {
  expect(uploadKind({ name, type })).toBe(kind);
});

describe('moveLessonInModules', () => {
  it('moves to a place in another module and renumbers both', () => {
    const next = moveLessonInModules(modules, 'a', 'm2', 0);
    expect(ids(next)).toEqual(['b', 'ac', '']);
    expect(next[0]!.lessons![0]).toMatchObject({ id: 'b', position: 1 });
    expect(next[1]!.lessons![0]).toMatchObject({ id: 'a', moduleId: 'm2', position: 1 });
    expect(ids(modules)).toEqual(['ab', 'c', '']);
  });

  it('appends by default, also to an empty module', () => {
    expect(ids(moveLessonInModules(modules, 'a', 'm2'))).toEqual(['b', 'ca', '']);
    expect(ids(moveLessonInModules(modules, 'c', 'm3'))).toEqual(['ab', '', 'c']);
  });

  it('keeps the list for an unknown lesson or module', () => {
    expect(moveLessonInModules(modules, 'x', 'm2')).toBe(modules);
    expect(moveLessonInModules(modules, 'a', 'x')).toBe(modules);
  });
});

describe('patchLessons', () => {
  it('changes only the given lessons, in any module', () => {
    const modules = [
      {
        id: 'm1',
        lessons: [
          { id: 'a', isPublished: false },
          { id: 'b', isPublished: false },
        ],
      },
      { id: 'm2', lessons: [{ id: 'c', isPublished: false }] },
    ] as AdminModule[];
    const next = patchLessons(modules, ['b', 'c'], { isPublished: true });
    expect(next.flatMap((m) => m.lessons!.map((l) => l.isPublished))).toEqual([false, true, true]);
    expect(modules[0]!.lessons![1]!.isPublished).toBe(false);
  });
});
