import { describe, expect, it } from 'vitest';
import { LANGUAGES, isLanguage, resolveLanguage } from './languages';

describe('LANGUAGES', () => {
  it('lists the eight game client languages, English first', () => {
    expect(LANGUAGES.map((l) => l.code)).toEqual(['en', 'de', 'fr', 'ru', 'ja', 'ko', 'es', 'zh']);
  });
});

describe('isLanguage', () => {
  it('accepts supported codes only', () => {
    expect(isLanguage('de')).toBe(true);
    expect(isLanguage('de-DE')).toBe(false);
    expect(isLanguage(null)).toBe(false);
  });
});

describe('resolveLanguage', () => {
  it('prefers a saved choice over the browser', () => {
    expect(resolveLanguage('fr', ['de-DE'])).toBe('fr');
  });

  it('ignores a saved value that is no longer supported', () => {
    expect(resolveLanguage('xx', ['de-DE'])).toBe('de');
  });

  it('matches the first browser language that is supported, by primary subtag', () => {
    expect(resolveLanguage(null, ['pt-BR', 'es-MX', 'de'])).toBe('es');
  });

  it('is not case sensitive', () => {
    expect(resolveLanguage(null, ['JA-jp'])).toBe('ja');
  });

  it('maps every Chinese variant to zh', () => {
    expect(resolveLanguage(null, ['zh-TW'])).toBe('zh');
    expect(resolveLanguage(null, ['zh-Hant-HK'])).toBe('zh');
  });

  it('falls back to English', () => {
    expect(resolveLanguage(null, ['pt-BR', 'it'])).toBe('en');
    expect(resolveLanguage(null, [])).toBe('en');
  });
});
