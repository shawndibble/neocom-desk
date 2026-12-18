import { useTranslation } from 'react-i18next';
import { Button, Panel } from '@/components/ui';
import type { FleetOp } from '@/engine/fleets/types';
import { useCharacters } from '@/features/character/useCharacters';
import { TermsList } from './TermsList';

export function ReimbursementDigest({ op, onOpen }: { op: FleetOp; onOpen: () => void }) {
  const { t } = useTranslation();
  const characters = useCharacters();
  const mine = new Set(characters.map((c) => c.characterId));
  const creator = mine.has(op.characterId);
  const claims = (op.claims ?? []).filter((claim) => creator || mine.has(claim.characterId));
  if (!op.reimbursement && claims.length === 0) return null;
  const pending = claims.filter((claim) => claim.state === 'pending').length;
  return (
    <Panel title={t('fleets.reimbursement.title')}>
      <div className="space-y-3 text-sm">
        {op.reimbursement && <TermsList terms={op.reimbursement} inline />}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-text-dim">
            {claims.length === 0
              ? t(
                  creator || (op.claims ?? []).length === 0
                    ? 'fleets.reimbursement.digestNone'
                    : 'fleets.reimbursement.digestMine'
                )
              : t('fleets.reimbursement.digest', { count: claims.length, pending })}
          </p>
          <Button variant="ghost" onClick={onOpen}>
            {t('fleets.reimbursement.digestOpen')}
          </Button>
        </div>
      </div>
    </Panel>
  );
}
