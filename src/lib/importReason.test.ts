import { describe, expect, it } from 'vitest';
import { importReasonText } from './importReason';

const t = (key: string, opts?: Record<string, unknown>) => `${key}|${JSON.stringify(opts ?? {})}`;

describe('importReasonText', () => {
  it('maps fixed reasons to keys', () => {
    expect(importReasonText(t, 'unknown item')).toBe('common.importReason.unknownItem|{}');
    expect(importReasonText(t, 'unparseable item line')).toBe(
      'common.importReason.unparseableItemLine|{}'
    );
  });

  it('carries the variable part of a reason', () => {
    expect(importReasonText(t, 'unknown skill: Gunnery')).toBe(
      'common.importReason.unknownSkill|{"value":"Gunnery"}'
    );
    expect(importReasonText(t, 'too many high slots')).toBe(
      'common.importReason.tooManySlots|{"value":"high"}'
    );
    expect(importReasonText(t, 'level out of range 1..5: 9')).toBe(
      'common.importReason.levelOutOfRange|{"value":"9"}'
    );
  });

  it('passes an unrecognised reason through', () => {
    expect(importReasonText(t, 'something else')).toBe('something else');
  });
});
