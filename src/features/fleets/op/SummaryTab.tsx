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
import { attendanceRows, fleetLength, hullRows, reportText } from '@/engine/fleets/opView';
import { fleetPayoutProgress } from '@/engine/communities/fleetPayouts';
import { opSummary, type FleetViewer } from '@/engine/fleets/ops';
import type { FleetOp } from '@/engine/fleets/types';
import { DAY_MS } from '@/lib/age';
import { writeToClipboard } from '@/lib/clipboard';
import { downloadCsv } from '@/lib/downloadCsv';
import { formatIsk } from '@/lib/isk';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { SplitPayoutDialog } from '../SplitPayoutDialog';
import { useFleetPayoutRows } from '../useFleetPayoutRows';
import { PilotName } from './parts';
import { useFleetClock } from './useFleetClock';
import { SrpClaimsPanel } from './SrpClaimsPanel';
import { useHullNames, usePilotNames, useSystemNames } from './useOpData';
import { StatCallouts } from '../StatCallouts';

function Payouts({ op }: { op: FleetOp }) {
  const { t } = useTranslation();
  const characterId = useActiveCharacter((state) => state.activeCharacterId);
  const ops = useMemo(() => [op], [op]);
  const rows = useFleetPayoutRows(characterId, ops).rows.filter((row) => row.op?.id === op.id);
  if (rows.length === 0) return null;
  return (
    <Panel title={t('fleets.payouts.title')}>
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
              <Link to="/fleets/payouts" className={entityLinkClassName()}>
                {row.name}
              </Link>
              <span className="text-text-dim tabular-nums">
                {t('fleets.payouts.toSplit', { isk: formatIsk(row.payout.totalIsk) })} ·{' '}
                {t('communities.payouts.paidOf', { paid, total })}
              </span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

export function SummaryTab({ op, viewer }: { op: FleetOp; viewer: FleetViewer }) {
  const { t } = useTranslation();
  const clock = useFleetClock();
  const pilotName = usePilotNames(op);
  const shipName = useHullNames(op);
  const rows = attendanceRows(op);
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
  const download = () =>
    downloadCsv(
      'fleet-attendance',
      rows,
      [
        { header: t('fleets.signups.pilot'), value: (row) => nameOf(row.characterId) },
        { header: t('fleets.signups.ship'), value: (row) => shipName(row.shipTypeId) },
        {
          header: t('fleets.attendance.lastSystem'),
          value: (row) => systems?.get(row.systemId) ?? row.systemId,
        },
        {
          header: t('fleets.summary.minutes'),
          value: (row) => Math.round(row.ms / 60_000),
        },
      ],
      new Date(),
      false,
      op.name
    );

  return (
    <div className="space-y-4">
      <StatCallouts items={callouts} />
      <div className="flex flex-wrap items-center justify-end gap-2">
        <p className="mr-auto w-full text-xs text-text-dim sm:w-auto">
          {t('fleets.attendance.kept', {
            date: clock.when(op.endedAt! + ATTENDANCE_KEEP_DAYS * DAY_MS),
          })}
        </p>
        {viewer.creator && rows.length > 0 && (
          <Button variant="primary" onClick={() => setSplitting(true)}>
            {t('fleets.summary.split')}
          </Button>
        )}
        <IconButton
          icon={<Icon.CopyToClipboard />}
          label={t('fleets.summary.copy')}
          onClick={copy}
        />
        <IconButton
          icon={<Icon.Download />}
          label={t('fleets.summary.download')}
          onClick={download}
          disabled={rows.length === 0}
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Payouts op={op} />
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
        {summary.notSeen.length > 0 && (
          <Panel title={t('fleets.summary.notSeen')}>
            <ul className="space-y-2 text-sm">
              {summary.notSeen.map((id) => (
                <li key={id}>
                  <PilotName characterId={id} name={pilotName(id)} />
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
      <SplitPayoutDialog open={splitting} onClose={() => setSplitting(false)} op={op} />
      {copied && <Toast message={t('fleets.summary.copied')} onClose={() => setCopied(false)} />}
    </div>
  );
}
