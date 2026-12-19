import type { Translate } from '@/lib/translate';

const FIXED: Readonly<Record<string, string>> = {
  'unknown item': 'unknownItem',
  'unknown ship': 'unknownShip',
  'unknown mutaplasmid': 'unknownMutaplasmid',
  'unsupported slot': 'unsupportedSlot',
  'malformed item': 'malformedItem',
  'unparseable item line': 'unparseableItemLine',
  'invalid or missing fit header': 'invalidFitHeader',
  'no skill level found (expected roman numeral I-V or 1-5)': 'noSkillLevel',
};

const PATTERNS: readonly [RegExp, string][] = [
  [/^unknown skill: (.*)$/, 'unknownSkill'],
  [/^unknown slot: (.*)$/, 'unknownSlot'],
  [/^too many (\w+) slots$/, 'tooManySlots'],
  [/^level out of range 1\.\.5: (.*)$/, 'levelOutOfRange'],
  [/^invalid or missing fit header, expected .*$/, 'invalidFitHeader'],
];

export function importReasonText(t: Translate, reason: string): string {
  const fixed = FIXED[reason];
  if (fixed) return t(`common.importReason.${fixed}`);
  for (const [pattern, key] of PATTERNS) {
    const match = pattern.exec(reason);
    if (match) return t(`common.importReason.${key}`, { value: match[1] });
  }
  return reason;
}
