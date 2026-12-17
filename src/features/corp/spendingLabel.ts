import { humanizeRefType } from '@/features/character/format';
import type { Translate } from '@/lib/translate';

const REF_PREFIX = 'ref:';

export function spendingKindLabel(t: Translate, kind: string): string {
  if (kind.startsWith(REF_PREFIX)) return humanizeRefType(kind.slice(REF_PREFIX.length));
  return t(`corp.wallet.spending.kind.${kind}`);
}
