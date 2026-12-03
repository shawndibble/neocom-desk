import { describe, expect, it } from 'vitest';
import { systemDotlanUrl } from './dotlan';

describe('systemDotlanUrl', () => {
  it('underscores spaces and encodes the rest', () => {
    expect(systemDotlanUrl('Jita')).toBe('https://evemaps.dotlan.net/system/Jita');
    expect(systemDotlanUrl('Old Man Star')).toBe('https://evemaps.dotlan.net/system/Old_Man_Star');
    expect(systemDotlanUrl('1-SMEB')).toBe('https://evemaps.dotlan.net/system/1-SMEB');
  });
});
