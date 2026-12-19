import { describe, it, expect } from 'vitest';
import { VIEW_PREFERENCE_KEYS } from '@/lib/viewPreferenceKeys';
import { MATERIALS_LAYOUT_SETTING_KEY } from './materialsLayout';

describe('materials layout setting', () => {
  it('is a view preference the Settings reset clears', () => {
    expect(VIEW_PREFERENCE_KEYS).toContain(MATERIALS_LAYOUT_SETTING_KEY);
  });

  it('is kept on this browser only, never under the synced prefix', () => {
    expect(MATERIALS_LAYOUT_SETTING_KEY.startsWith('sync.')).toBe(false);
  });
});
