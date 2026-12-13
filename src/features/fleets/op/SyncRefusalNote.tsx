import { useTranslation } from 'react-i18next';
import { InlineError } from '@/components/ui/InlineError';
import type { FleetOp, FleetRefusal } from '@/engine/fleets/types';

function refusalKey({ of, reason }: FleetRefusal) {
  if (of === 'attendance') return 'attendance' as const;
  if (reason === 'invalid-argument') return 'invalid' as const;
  if (reason === 'too-many-ops') return 'tooManyOps' as const;
  if (reason === 'not-in-audience') return 'notInAudience' as const;
  return 'publish' as const;
}

export function SyncRefusalNote({ op }: { op: FleetOp }) {
  const { t } = useTranslation();
  if (!op.refusal) return null;
  return <InlineError>{t(`fleets.op.refused.${refusalKey(op.refusal)}`)}</InlineError>;
}
