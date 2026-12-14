import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { EmptyState, Panel, Spinner, ValueList, ValueRow } from '@/components/ui';
import { opState } from '@/engine/fleets/ops';
import type { FleetOp } from '@/engine/fleets/types';
import { useCharactersOrLoading } from '@/features/character/useCharacters';
import { useFleetOp } from '@/features/fleets/fleetStore';
import { ShipName, SignedUpLine, StatePill } from '@/features/fleets/op/parts';
import { formatOpStart } from '@/features/fleets/opText';
import { useHullNames } from '@/features/fleets/op/useOpData';
import { useShipActions } from '@/features/fleets/op/useShipActions';
import { TermsList } from '@/features/fleets/reimbursement/TermsList';
import { ShareShell } from '@/features/share/ShareShell';
import { useTimeZone } from '@/lib/timeFormat';

function OwnEntry({ op, mine }: { op: FleetOp; mine: ReadonlySet<number> }) {
  const { t } = useTranslation();
  const shipName = useHullNames(op);
  const { primary, withdraw, dialog, signUp, waiting } = useShipActions(op, mine);
  const state = opState(op);
  if (state === 'done') {
    return <p className="text-sm">{t('fleets.share.done')}</p>;
  }
  if (mine.size === 0) return <p className="text-sm">{t('fleets.share.logIn')}</p>;
  return (
    <div className="space-y-3 text-sm">
      {signUp && (
        <p>
          <SignedUpLine op={op} signUp={signUp} shipName={shipName} shared />
        </p>
      )}
      {waiting && state === 'live' && <p>{t('fleets.op.you.onWaitlist')}</p>}
      <div className="flex flex-wrap gap-2">
        {primary}
        {withdraw}
      </div>
      {dialog}
    </div>
  );
}

function SharedOp({ op, mine }: { op: FleetOp; mine: ReadonlySet<number> }) {
  const { t } = useTranslation();
  const zone = useTimeZone();
  const shipName = useHullNames(op);
  const state = opState(op);
  return (
    <>
      <div className="space-y-1">
        <p className="text-xl font-semibold tracking-widest uppercase" aria-hidden="true">
          {op.name}
        </p>
        <StatePill state={state} />
        <p className="text-sm text-text-dim">{t('fleets.share.runBy', { name: op.creatorName })}</p>
      </div>
      <Panel title={t('fleets.op.details.title')}>
        <ValueList>
          <ValueRow
            label={t('fleets.op.details.starts')}
            value={
              <span className="block max-w-56 text-right sm:max-w-none">
                {formatOpStart(op.startsAt, zone, t)}
              </span>
            }
          />
          {op.formUp && <ValueRow label={t('fleets.op.details.formUp')} value={op.formUp} />}
        </ValueList>
        {op.briefing && <p className="mt-3 text-sm whitespace-pre-wrap">{op.briefing}</p>}
      </Panel>
      {op.reimbursement && (
        <Panel title={t('fleets.reimbursement.title')}>
          <TermsList terms={op.reimbursement} />
        </Panel>
      )}
      {op.fits.length > 0 && (
        <Panel title={t('fleets.share.fits')}>
          <ul className="space-y-2 text-sm">
            {op.fits.map((fit) => (
              <li key={fit.id} className="flex flex-wrap items-baseline gap-x-3">
                <span className="min-w-0 flex-1 basis-48 break-words">
                  <ShipName
                    typeId={fit.shipTypeId}
                    name={shipName(fit.shipTypeId)}
                    eft={fit.eft}
                    shared
                  />
                  <span className="block text-xs text-text-dim">{fit.name}</span>
                </span>
                <span>{t(`fleets.op.role.${fit.role}`)}</span>
                {fit.wanted !== null && (
                  <span className="text-text-dim">
                    {t('fleets.op.ships.wanted', { count: fit.wanted })}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <Panel title={t('fleets.share.signUp')}>
        <OwnEntry op={op} mine={mine} />
        <p className="mt-3 text-xs text-text-dim">{t('fleets.share.privacy')}</p>
      </Panel>
    </>
  );
}

export function SharedFleetOp() {
  const { t } = useTranslation();
  const { opId } = useParams();
  const op = useFleetOp(opId);
  const characters = useCharactersOrLoading();
  const mine = useMemo(() => new Set(characters?.map((c) => c.characterId)), [characters]);
  const loading = op === undefined || characters === undefined || (op && op.id !== opId);
  const shared = op?.audience.kind === 'link' ? op : null;
  return (
    <ShareShell
      title={shared?.name ?? t('fleets.op.title')}
      openInApp={shared ? { path: `/fleets/${shared.id}` } : undefined}
    >
      {loading ? (
        <Spinner block="page" label={t('common.loading')} />
      ) : shared ? (
        <SharedOp op={shared} mine={mine} />
      ) : (
        <EmptyState title={t('fleets.share.missing')} hint={t('fleets.share.missingHint')} />
      )}
    </ShareShell>
  );
}
