import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { entityLinkClassName, Panel, ProgressBar, ValueList, ValueRow } from '@/components/ui';
import { roleRows } from '@/engine/fleets/opView';
import { opState, type FleetViewer } from '@/engine/fleets/ops';
import { FLEET_CAP, type FleetOp } from '@/engine/fleets/types';
import { useTimeZone } from '@/lib/timeFormat';
import { DoctrineShips } from './DoctrineShips';
import { PilotName } from './parts';
import { audienceLabel, formatOpStart } from '../opText';
import { ReimbursementDigest } from '../reimbursement/ReimbursementDigest';
import { ReimbursementPanel } from '../reimbursement/ReimbursementPanel';
import { TermsList } from '../reimbursement/TermsList';
import { useHullNames } from './useOpData';
import { YouPanel } from './YouPanel';

function Roles({ op }: { op: FleetOp }) {
  const { t } = useTranslation();
  const rows = roleRows(op);
  if (rows.length === 0) return null;
  return (
    <Panel title={t('fleets.op.roles.title')}>
      <ul className="space-y-2 text-sm">
        {rows.map((row) => {
          const role = t(`fleets.op.role.${row.role}`);
          return (
            <li key={row.role} className="space-y-1">
              <span className="flex justify-between gap-2">
                <span>{role}</span>
                <span className="text-text-dim tabular-nums">
                  {row.wanted === null
                    ? row.have
                    : t('fleets.op.roles.of', { have: row.have, wanted: row.wanted })}
                </span>
              </span>
              {row.wanted !== null && (
                <ProgressBar
                  label={t('fleets.op.roles.filled', { role })}
                  value={Math.min(row.have, row.wanted)}
                  max={row.wanted}
                  tone={row.have >= row.wanted ? 'success' : 'warning'}
                />
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

export function OverviewTab({
  op,
  mine,
  viewer,
  onOpenSummary,
}: {
  op: FleetOp;
  mine: ReadonlySet<number>;
  viewer: FleetViewer;
  onOpenSummary: () => void;
}) {
  const { t } = useTranslation();
  const zone = useTimeZone();
  const shipName = useHullNames(op);
  const person = (id: number, name: string): ReactNode => (
    <PilotName characterId={id} name={name} portrait={false} />
  );
  const sameBoss = op.characterId === op.bossId;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        {op.briefing && (
          <Panel title={t('fleets.op.briefing')}>
            <p className="text-sm whitespace-pre-wrap">{op.briefing}</p>
          </Panel>
        )}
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
            <ValueRow label={t('fleets.op.details.type')} value={t(`fleets.op.type.${op.type}`)} />
            {sameBoss ? (
              <ValueRow
                label={t('fleets.op.details.runByBoss')}
                value={person(op.characterId, op.creatorName)}
              />
            ) : (
              <>
                <ValueRow
                  label={t('fleets.op.details.runBy')}
                  value={person(op.characterId, op.creatorName)}
                />
                <ValueRow
                  label={t('fleets.op.details.boss')}
                  value={person(op.bossId, op.bossName)}
                />
              </>
            )}
            <ValueRow
              label={t('fleets.op.details.audience')}
              value={audienceLabel(op.audience, t)}
            />
            {op.pilotLimit < FLEET_CAP && (
              <ValueRow label={t('fleets.op.details.pilotLimit')} value={op.pilotLimit} />
            )}
            {op.calendarEventId !== null && (
              <ValueRow
                label={t('fleets.op.details.calendar')}
                value={
                  <Link to="/calendar" className={entityLinkClassName()}>
                    {t('fleets.op.details.openCalendar')}
                  </Link>
                }
              />
            )}
          </ValueList>
        </Panel>
        {opState(op) === 'done' ? (
          <ReimbursementDigest op={op} onOpen={onOpenSummary} />
        ) : opState(op) === 'live' || mine.has(op.characterId) ? (
          <ReimbursementPanel op={op} />
        ) : (
          op.reimbursement && (
            <Panel title={t('fleets.reimbursement.title')}>
              <TermsList terms={op.reimbursement} />
            </Panel>
          )
        )}
        {op.fits.length > 0 && <DoctrineShips op={op} shipName={shipName} />}
      </div>
      <div className="order-first space-y-4 lg:order-none">
        <YouPanel op={op} mine={mine} viewer={viewer} shipName={shipName} />
        <Roles op={op} />
      </div>
    </div>
  );
}
