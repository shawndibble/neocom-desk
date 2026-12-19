import { afterEach, describe, it, expect } from 'vitest';
import i18n from '@/i18n';
import { withArticle } from './article';

afterEach(async () => {
  await i18n.changeLanguage('en');
});

describe('withArticle', () => {
  it('uses "an" before a vowel sound', () => {
    expect(withArticle('Ice')).toBe('an Ice');
    expect(withArticle('Oceanic')).toBe('an Oceanic');
  });
  it('uses "a" before a consonant', () => {
    expect(withArticle('Lava')).toBe('a Lava');
    expect(withArticle('Barren')).toBe('a Barren');
    expect(withArticle('Gas')).toBe('a Gas');
  });
  it('leaves the name bare outside English', async () => {
    await i18n.changeLanguage('de');
    expect(withArticle('Eis')).toBe('Eis');
  });
});
