import { describe, expect, it } from 'vitest';
import en from '../../messages/en.json';
import ru from '../../messages/ru.json';
import uz from '../../messages/uz.json';
import { isLocale, localeFromAcceptLanguage, LOCALES, resolveLocale } from './config';

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): Record<string, string> {
  return Object.entries(tree).reduce<Record<string, string>>((out, [key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') out[path] = value;
    else Object.assign(out, flatten(value, path));
    return out;
  }, {});
}

/** ICU argument names, e.g. `{count, plural, …}` → count, `{name}` → name. Escaped '{{0}}' is ignored. */
function argNames(message: string): string[] {
  const unescaped = message.replace(/'[^']*'/g, '');
  return [
    ...new Set([...unescaped.matchAll(/\{\s*([a-zA-Z_]\w*)\s*[,}]/g)].map((m) => m[1]!)),
  ].sort();
}

const catalogs = { uz, ru, en } as Record<string, Tree>;

describe('locale resolution', () => {
  it('knows uz, ru and en', () => {
    expect(LOCALES).toEqual(['uz', 'ru', 'en']);
    expect(isLocale('ru')).toBe(true);
    expect(isLocale('de')).toBe(false);
    expect(isLocale(undefined)).toBe(false);
  });

  it('prefers the cookie', () => {
    expect(resolveLocale('en', 'ru-RU,ru;q=0.9')).toBe('en');
  });

  it('ignores an unknown cookie and uses Accept-Language', () => {
    expect(resolveLocale('xx', 'ru-RU,ru;q=0.9,en;q=0.8')).toBe('ru');
  });

  it('ranks Accept-Language by q and skips unsupported languages', () => {
    expect(localeFromAcceptLanguage('de-DE,de;q=0.9,en;q=0.8,ru;q=0.7')).toBe('en');
    expect(localeFromAcceptLanguage('ru;q=0.5,en;q=0.9')).toBe('en');
    expect(localeFromAcceptLanguage('uz-Latn-UZ')).toBe('uz');
    expect(localeFromAcceptLanguage('en;q=0')).toBeUndefined();
  });

  it('falls back to Uzbek', () => {
    expect(resolveLocale(undefined, undefined)).toBe('uz');
    expect(resolveLocale(null, 'de-DE,fr;q=0.8')).toBe('uz');
  });
});

describe('message catalogs', () => {
  const base = flatten(uz as Tree);

  for (const locale of LOCALES) {
    it(`${locale}: has every uz key and no extra keys`, () => {
      expect(Object.keys(flatten(catalogs[locale]!)).sort()).toEqual(Object.keys(base).sort());
    });

    it(`${locale}: uses the same ICU arguments as uz and no empty strings`, () => {
      const messages = flatten(catalogs[locale]!);
      for (const [key, text] of Object.entries(base)) {
        expect(messages[key]?.trim(), key).toBeTruthy();
        expect(argNames(messages[key]!), key).toEqual(argNames(text));
      }
    });
  }
});
