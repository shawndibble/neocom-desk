// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LANGUAGE_STORAGE_KEY, detectLanguage, hasTranslations } from './language';

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('detectLanguage', () => {
  it('uses the browser language list', () => {
    vi.stubGlobal('navigator', { languages: ['ru-RU', 'en'] });
    expect(detectLanguage()).toBe('ru');
  });

  it('lets a saved choice beat the browser', () => {
    vi.stubGlobal('navigator', { languages: ['ru-RU'] });
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'ja');
    expect(detectLanguage()).toBe('ja');
  });

  it('is English when the browser language is not supported', () => {
    vi.stubGlobal('navigator', { languages: ['pt-BR'] });
    expect(detectLanguage()).toBe('en');
  });
});

describe('hasTranslations', () => {
  it('is always true for English', () => {
    expect(hasTranslations('en')).toBe(true);
  });
});
