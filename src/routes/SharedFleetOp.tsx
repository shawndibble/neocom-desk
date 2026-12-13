import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { EmptyState, Panel, Spinner, ValueList, ValueRow } from '@/components/ui';
import { opState } from '@/engine/fleets/ops';
import type { FleetOp } from '@/engine/fleets/types';
import { useCharactersOrLoading } from '@/features/character/useCharacters';
import { useFleetOp } from '@/features/fleets/fleetStore';
import { formatOpStart } from '@/features/fleets/opText';
import { useHullNames } from '@/features/fleets/op/useOpData';
import { useShipActions } from '@/features/fleets/op/useShipActions';
import { ShareShell } from '@/features/share/ShareShell';
import { useTimeZone } from '@/lib/timeFormat';

function OwnEntry({ op, mine }: { op: FleetOp; mine: ReadonlySet<number> }) {
  const { t } = useTranslation();
  const shipName = useHullNames(op);
  const { primary, withdraw, dialog, signUp, waiting } = useShipActions(op, mine);
  const state = opState(op);
  if (state === 'done' || state === 'cancelled') {
    return <p className="text-sm">{t(`fleets.share.${state}`)}</p>;
  }
  if (mine.size === 0) return <p className="text-sm">{t('fleets.share.logIn')}</p>;
  return (
    <div className="space-y-3 text-sm">
      {signUp && (
        <p>
          {t(`fleets.op.you.signedUp.${signUp.answer}`, {
            role: t(`fleets.op.role.${signUp.role}`),
            ship: shipName(signUp.shipTypeId),
          })}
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
  const ships = [...new Set(op.fits.map((fit) => shipName(fit.shipTypeId)))].join(', ');
  return (
    <>
      <div className="space-y-1">
        <p className="text-xl font-semibold tracking-widest uppercase" aria-hidden="true">
          {op.name}
        </p>
        <p className="text-sm text-text-dim">{t('fleets.share.runBy', { name: op.creatorName })}</p>
      </div>
      <Panel title={t('fleets.op.details.title')}>
        <ValueList>
          <ValueRow
            label={t('fleets.op.details.starts')}
            value={formatOpStart(op.startsAt, zone, t)}
          />
          {op.formUp && <ValueRow label={t('fleets.op.details.formUp')} value={op.formUp} />}
          {ships && <ValueRow label={t('fleets.share.ships')} value={ships} />}
        </ValueList>
        {op.briefing && <p className="mt-3 text-sm whitespace-pre-wrap">{op.briefing}</p>}
      </Panel>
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
