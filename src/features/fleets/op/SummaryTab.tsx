import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Button,
  entityLinkClassName,
  IconButton,
  Panel,
  Toast,
  ValueList,
  ValueRow,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { ATTENDANCE_KEEP_DAYS } from '@/engine/fleets/attendance';
import {
  attendanceRows,
  fleetLength,
  hullRows,
  opRoster,
  reportText,
} from '@/engine/fleets/opView';
import { fleetPayoutProgress } from '@/engine/communities/fleetPayouts';
import { opSummary, type FleetViewer } from '@/engine/fleets/ops';
import type { FleetOp } from '@/engine/fleets/types';
import { DAY_MS, MINUTE_MS } from '@/lib/age';
import { writeToClipboard } from '@/lib/clipboard';
import { downloadCsv } from '@/lib/downloadCsv';
import { formatIsk } from '@/lib/isk';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useFleetOps } from '../fleetStore';
import { LocalPayoutWalletSync } from '../LocalPayoutWalletSync';
import { toDateTimeInput } from '../opText';
import { ReimbursementPanel } from '../reimbursement/ReimbursementPanel';
import { SplitPayoutDialog } from '../SplitPayoutDialog';
import { useFleetPayoutRows } from '../useFleetPayoutRows';
import { PilotName } from './parts';
import { useFleetClock } from './useFleetClock';
import { SrpClaimsPanel } from './SrpClaimsPanel';
import { useHullNames, usePilotNames, useSystemNames } from './useOpData';
import { StatCallouts } from '../StatCallouts';

function Payouts({ op, onSplit }: { op: FleetOp; onSplit: (() => void) | null }) {
  const { t } = useTranslation();
  const characterId = useActiveCharacter((state) => state.activeCharacterId);
  const stored = useFleetOps();
  const ops = useMemo(() => [op], [op]);
  const rows = useFleetPayoutRows(characterId, ops).rows.filter((row) => row.op?.id === op.id);
  if (rows.length === 0 && !onSplit) return null;
  return (
    <Panel
      title={t('fleets.payouts.title')}
      actions={
        onSplit && (
          <Button size="sm" onClick={onSplit}>
            {t('fleets.summary.split')}
          </Button>
        )
      }
    >
      {rows.length === 0 ? (
        <p className="text-sm text-text-dim">{t('fleets.summary.noPayouts')}</p>
      ) : (
        <ul className="space-y-2 text-sm">
          {rows.map((row) => {
            const { paid, total } =
              row.kind === 'local'
                ? {
                    paid: row.payout.shares.filter((share) => share.paid).length,
                    total: row.payout.shares.length,
                  }
                : fleetPayoutProgress(row.payout);
            return (
              <li key={row.key} className="flex flex-wrap justify-between gap-2">
                <Link
                  to={`/fleets/payouts?${new URLSearchParams({ payout: row.payout.id })}`}
                  className={entityLinkClassName()}
                >
                  {row.name}
                </Link>
                <span className="text-text-dim tabular-nums">
                  {t('communities.payouts.isk', { isk: formatIsk(row.payout.totalIsk) })} ·{' '}
                  {t('communities.payouts.paidOf', { paid, total })}
                </span>
                {row.kind === 'local' && stored && (
                  <LocalPayoutWalletSync op={row.op} ops={stored} payout={row.payout} />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

export function SummaryTab({ op, viewer }: { op: FleetOp; viewer: FleetViewer }) {
  const { t } = useTranslation();
  const clock = useFleetClock();
  const pilotName = usePilotNames(op);
  const shipName = useHullNames(op);
  const rows = attendanceRows(op);
  const roster = opRoster(op);
  const systems = useSystemNames(rows.map((r) => r.systemId));
  const [copied, setCopied] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const summary = opSummary(op);
  const hulls = hullRows(op);
  const nameOf = (id: number) => pilotName(id) ?? t('fleets.op.unnamedPilot');

  const callouts = [
    { label: t('fleets.summary.pilots'), value: summary.pilots },
    ...(op.takesSignUps
      ? [
          {
            label: t('fleets.summary.turnedOut'),
            value: summary.turnedOut,
            note: t('fleets.summary.ofSignedUp', { count: summary.signedUp }),
          },
          {
            label: t('fleets.summary.walkIns'),
            value: summary.walkIns.length,
            note: t('fleets.summary.noSignUp'),
          },
        ]
      : []),
    { label: t('fleets.summary.length'), value: fleetLength(summary.lengthMs) },
  ];

  const copy = () => {
    const report = reportText(op, {
      t,
      pilotName: nameOf,
      shipName,
      date: clock.when(op.startedAt!),
    });
    void writeToClipboard(report).then(
      () => setCopied(true),
      () => undefined
    );
  };
  const eveStamp = (ms: number) => toDateTimeInput(ms, 'eve').replace('T', ' ');
  const download = () =>
    downloadCsv(
      'fleet-attendance',
      roster,
      [
        { header: t('fleets.signups.pilot'), value: (row) => nameOf(row.characterId) },
        {
          header: t('fleets.roster.outcome'),
          value: (row) => t(`fleets.roster.outcomes.${row.outcome}`),
        },
        {
          header: t('fleets.summary.signedShip'),
          value: (row) => (row.signedShipTypeId === null ? '' : shipName(row.signedShipTypeId)),
        },
        {
          header: t('fleets.summary.flownShip'),
          value: (row) => (row.flown ? shipName(row.flown.shipTypeId) : ''),
        },
        {
          header: t('fleets.attendance.lastSystem'),
          value: (row) =>
            row.flown ? (systems?.get(row.flown.systemId) ?? row.flown.systemId) : '',
        },
        {
          header: t('fleets.summary.minutes'),
          value: (row) => Math.round((row.flown?.ms ?? 0) / MINUTE_MS),
        },
        {
          header: t('fleets.summary.csv.joined'),
          value: (row) => (row.flown ? eveStamp(row.flown.firstSeenAt) : ''),
        },
        {
          header: t('fleets.summary.csv.left'),
          value: (row) => (row.flown ? eveStamp(row.flown.spans.at(-1)!.to) : ''),
        },
      ],
      new Date(op.startedAt ?? op.startsAt),
      false,
      op.name
    );

  return (
    <div className="space-y-4">
      <StatCallouts items={callouts} />
      <div className="flex items-center justify-end gap-2">
        <p className="mr-auto min-w-0 text-xs text-text-dim">
          {t('fleets.attendance.kept', {
            date: clock.day(op.endedAt! + ATTENDANCE_KEEP_DAYS * DAY_MS),
          })}
        </p>
        <IconButton
          icon={<Icon.CopyToClipboard />}
          label={t('fleets.summary.copy')}
          onClick={copy}
        />
        <IconButton
          icon={<Icon.Download />}
          label={t('fleets.summary.download')}
          onClick={download}
          disabled={roster.length === 0}
        />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ReimbursementPanel op={op} compact />
        <div className="space-y-4">
          <Payouts
            op={op}
            onSplit={viewer.creator && rows.length > 0 ? () => setSplitting(true) : null}
          />
          <SrpClaimsPanel op={op} pilotName={pilotName} />
          {hulls.length > 0 && (
            <Panel title={t('fleets.summary.hulls')}>
              <ValueList>
                {hulls.map((hull) => (
                  <ValueRow
                    key={hull.shipTypeId}
                    label={shipName(hull.shipTypeId)}
                    note={t(`fleets.op.role.${hull.role}`)}
                    value={
                      hull.wanted === null
                        ? hull.have
                        : t('fleets.op.roles.of', { have: hull.have, wanted: hull.wanted })
                    }
                    tone={
                      hull.wanted === null
                        ? 'default'
                        : hull.have >= hull.wanted
                          ? 'success'
                          : 'warning'
                    }
                  />
                ))}
              </ValueList>
            </Panel>
          )}
          {(['no-show', 'not-invited'] as const).map((outcome) => {
            const missed = roster.filter((row) => row.outcome === outcome);
            return (
              missed.length > 0 && (
                <Panel
                  key={outcome}
                  title={t(
                    outcome === 'no-show' ? 'fleets.summary.noShows' : 'fleets.summary.notInvited'
                  )}
                >
                  <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                    {missed.map(({ characterId }) => (
                      <li key={characterId}>
                        <PilotName
                          characterId={characterId}
                          name={pilotName(characterId)}
                          portrait={false}
                        />
                      </li>
                    ))}
                  </ul>
                </Panel>
              )
            );
          })}
        </div>
      </div>
      <SplitPayoutDialog open={splitting} onClose={() => setSplitting(false)} op={op} />
      {copied && <Toast message={t('fleets.summary.copied')} onClose={() => setCopied(false)} />}
    </div>
  );
}
