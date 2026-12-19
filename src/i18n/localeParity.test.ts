import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import en from './locales/en.json';
import { LANGUAGES } from './languages';
import { compareLocale, flatten, pluralCategories, type LocaleTree } from './localeParity';

describe('compareLocale', () => {
  const source: LocaleTree = {
    a: 'Hello {{name}}',
    jumps_one: '{{count}} jump',
    jumps_other: '{{count}} jumps',
    link: 'See <1>this</1>',
  };

  it('passes a faithful translation', () => {
    const de: LocaleTree = {
      a: 'Hallo {{name}}',
      jumps_one: '{{count}} Sprung',
      jumps_other: '{{count}} Sprünge',
      link: 'Siehe <1>das</1>',
    };
    expect(compareLocale(source, de, 'de')).toEqual([]);
  });

  it('flags missing keys, lost placeholders, lost tags and extras', () => {
    const bad: LocaleTree = { a: 'Hallo', jumps_one: 'x', link: 'Siehe das', extra: 'z' };
    expect(compareLocale(source, bad, 'de')).toEqual([
      'tokens a: {{name}} -> ',
      'tokens link: </1> <1> -> ',
      'missing jumps_other',
      'extra extra',
    ]);
  });

  it('wants every plural form the language uses', () => {
    const ru: LocaleTree = {
      a: 'Привет {{name}}',
      jumps_one: '{{count}} прыжок',
      jumps_other: '{{count}} прыжков',
      link: 'См. <1>это</1>',
    };
    expect(compareLocale(source, ru, 'ru')).toEqual(['missing jumps_few', 'missing jumps_many']);
  });

  it('wants one plural form for languages without plurals', () => {
    expect(pluralCategories('ja')).toEqual(['other']);
    const ja: LocaleTree = {
      a: 'こんにちは {{name}}',
      jumps_other: '{{count}} ジャンプ',
      link: '<1>これ</1>を見る',
    };
    expect(compareLocale(source, ja, 'ja')).toEqual([]);
  });
});

describe('shipped locale files', () => {
  it('has English as the source', () => {
    expect(flatten(en as LocaleTree).size).toBeGreaterThan(0);
  });

  for (const { code } of LANGUAGES) {
    const file = new URL(`./locales/${code}.json`, import.meta.url);
    if (code === 'en' || !existsSync(file)) continue;
    it(`${code} matches en.json`, () => {
      const tree = JSON.parse(readFileSync(file, 'utf8')) as LocaleTree;
      const problems = compareLocale(en as LocaleTree, tree, code);
      expect(problems.filter((problem) => /^(empty|tokens) /.test(problem))).toEqual([]);
      expect(flatten(tree).size).toBeGreaterThan(0);
    });
  }
});
