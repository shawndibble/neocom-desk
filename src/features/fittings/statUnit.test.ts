import { describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import { STAT_DIGITS, FLAG_STATS, type StatChangeKey } from '@/engine/fittings/variationDelta';
import { statUnit } from './statUnit';

const t = i18n.t.bind(i18n);

const NUMERIC_KEYS = (Object.keys(STAT_DIGITS) as StatChangeKey[]).filter(
  (key) => key !== 'capacitor' && !FLAG_STATS.has(key)
);

describe('statUnit', () => {
  it('reads the unit that follows the value in the stat string', () => {
    expect(statUnit('cpuUsed', t)).toBe(' tf');
    expect(statUnit('shieldEmResonance', t)).toBe('%');
    expect(statUnit('ehp', t)).toBe('');
  });

  it('never leaks a placeholder or a key path for any stat a column can show', () => {
    for (const key of NUMERIC_KEYS) {
      const unit = statUnit(key, t);
      expect(unit, key).not.toContain('{{');
      expect(unit, key).not.toContain('fittings.');
    }
  });
});
