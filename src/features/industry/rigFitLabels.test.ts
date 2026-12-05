import { describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import { rigFitSummaryLabel, rigKindLabel } from './rigFitLabels';

const t = i18n.t.bind(i18n);

describe('rigKindLabel', () => {
  it('names a lab rig with its size, kind and tier', () => {
    expect(rigKindLabel('inventionCostT2', t)).toBe('M-Set Invention Cost Optimization II');
    expect(rigKindLabel('labT1', t)).toBe('XL-Set Laboratory Optimization I');
  });

  it('still names engineering rigs and empty slots', () => {
    expect(rigKindLabel('none', t)).toBe('None');
    expect(rigFitSummaryLabel(['copyTimeT1', 'none', 'none'], t)).toBe(
      'M-Set Blueprint Copy Accelerator I'
    );
  });
});
