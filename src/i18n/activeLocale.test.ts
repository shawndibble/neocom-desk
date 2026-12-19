import { afterEach, describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import { activeLocale } from './activeLocale';

afterEach(async () => {
  await i18n.changeLanguage('en');
});

describe('activeLocale', () => {
  it('leaves English to the browser locale', () => {
    expect(activeLocale()).toBeUndefined();
  });

  it('returns the chosen language otherwise', async () => {
    await i18n.changeLanguage('de');
    expect(activeLocale()).toBe('de');
  });
});
