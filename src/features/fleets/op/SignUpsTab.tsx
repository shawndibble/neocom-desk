import { useTranslation } from 'react-i18next';
import {
  DataTable,
  EmptyState,
  MenuItem,
  Panel,
  RowActionsMenu,
  type DataTableColumn,
} from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { attendanceRows } from '@/engine/fleets/opView';
import { opState, waitlistOf, type FleetViewer } from '@/engine/fleets/ops';
import type { FleetOp, FleetSignUp } from '@/engine/fleets/types';
import { formatAge, MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';
import { useIsPhone } from '@/lib/useIsPhone';
import { removeSignUp } from '../fleetStore';
import { FitMarks } from '../FitMarks';
import { PilotName, ShipName, SkillCheck } from './parts';
import { skillRank } from './skillRank';
import { usePilotDialogs } from './PilotDialogs';
import { useHullNames, useStandings } from './useOpData';
import { usePhoneTable } from './usePhoneTable';
import { useRosterFilter } from './useRosterFilter';
import { Waitlist } from './Waitlist';

export function SignUpsTab({
  op,
  mine,
  viewer,
}: {
  op: FleetOp;
  mine: ReadonlySet<number>;
  viewer: FleetViewer;
}) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const now = useTicker(MINUTE_MS);
  const state = opState(op);
  const shipName = useHullNames(op);
  const standings = useStandings(op.signUps.map((s) => s.characterId));
  const { menuItems, dialogs } = usePilotDialogs(op);
  const attendance = attendanceRows(op);
  const present = new Set(
    attendance.filter((row) => state === 'done' || row.inFleet).map((row) => row.characterId)
  );
  const started = state === 'live' || state === 'done';
  const presentKey = state === 'done' ? 'came' : 'inFleet';
  const absentKey = state === 'done' ? 'noShow' : 'notYet';

  const ship = (s: FleetSignUp) => <ShipName typeId={s.shipTypeId} name={shipName(s.shipTypeId)} />;
  const columns: DataTableColumn<FleetSignUp>[] = [
    {
      id: 'pilot',
      header: t('fleets.signups.pilot'),
      primary: true,
      sortValue: (s) => s.name,
      render: (s) => (
        <PilotName
          characterId={s.characterId}
          name={s.name}
          standing={standings?.get(s.characterId)}
          detail={
            phone ? (
              <>
                {t(`fleets.op.role.${s.role}`)} · {ship(s)}
                <FitMarks op={op} pilot={s} />
                <SkillCheck op={op} pilot={s} own={mine.has(s.characterId)} />
              </>
            ) : undefined
          }
        />
      ),
    },
    {
      id: 'role',
      header: t('fleets.signups.role'),
      phoneHidden: true,
      sortValue: (s) => t(`fleets.op.role.${s.role}`),
      render: (s) => t(`fleets.op.role.${s.role}`),
    },
    {
      id: 'ship',
      header: t('fleets.signups.ship'),
      phoneHidden: true,
      sortValue: (s) => shipName(s.shipTypeId),
      render: (s) => (
        <span className="inline-flex items-center gap-1.5">
          {ship(s)}
          <FitMarks op={op} pilot={s} />
        </span>
      ),
    },
    ...(started
      ? [
          {
            id: 'present',
            header: t(`fleets.signups.${state === 'done' ? 'came' : 'inFleet'}`),
            cardCorner: true,
            sortValue: (s: FleetSignUp) => (present.has(s.characterId) ? 1 : 0),
            render: (s: FleetSignUp) =>
              present.has(s.characterId) ? (
                <Pill tone="success">{t(`fleets.signups.${presentKey}`)}</Pill>
              ) : (
                <Pill>{t(`fleets.signups.${absentKey}`)}</Pill>
              ),
          },
        ]
      : []),
    {
      id: 'fit',
      header: t('fleets.signups.fitCheck'),
      phoneHidden: true,
      sortValue: skillRank,
      render: (s) => <SkillCheck op={op} pilot={s} own={mine.has(s.characterId)} />,
    },
    {
      id: 'answer',
      header: t('fleets.signups.answer'),
      phoneHidden: true,
      sortValue: (s) => s.answer,
      render: (s) => (
        <Pill tone={s.answer === 'coming' ? 'success' : 'neutral'}>
          {t(`fleets.signups.answers.${s.answer}`)}
        </Pill>
      ),
    },
    {
      id: 'when',
      header: t('fleets.signups.signedUpAt'),
      phoneHidden: true,
      sortValue: (s) => s.at,
      render: (s) => formatAge(now - s.at, t),
    },
  ];

  const { shown, bar, searchable } = useRosterFilter(
    op.signUps,
    (s) => s.name,
    (s) => s.role
  );
  const { table, picker } = usePhoneTable(columns, shown, {
    columnId: 'when',
    direction: 'asc',
  });
  const waiting = waitlistOf(op);
  const total = op.signUps.length;
  const meta = started
    ? t(`fleets.signups.meta.${presentKey}`, {
        count: total,
        present: op.signUps.filter((s) => present.has(s.characterId)).length,
      })
    : t('fleets.signups.meta.planned', { count: total });

  return (
    <div className="space-y-4">
      <Panel
        title={t('fleets.signups.title')}
        meta={meta}
        actions={searchable ? undefined : picker}
        padded={false}
      >
        {bar(picker)}
        {total === 0 ? (
          <EmptyState
            title={t('fleets.signups.empty')}
            hint={op.takesSignUps ? undefined : t('fleets.signups.off')}
          />
        ) : (
          <DataTable
            {...table}
            label={t('fleets.signups.title')}
            stackLayout="dense"
            groupBy={{
              key: (s) => s.answer,
              minSize: 1,
              defaultExpanded: () => true,
              renderHeader: (rows) => (
                <span className="text-xs font-semibold uppercase">
                  {t(`fleets.signups.answers.${rows[0]!.answer}`)} · {rows.length}
                </span>
              ),
            }}
            rowKey={(s) => s.characterId}
            rowMoreActions
            rowContextMenu={(s, tr) => (
              <RowActionsMenu
                name={s.name}
                modal={false}
                linksKeepBrowserMenu
                items={menuItems(s, {
                  checks: viewer.creator,
                  role: viewer.creator || mine.has(s.characterId) ? s.role : null,
                  extra: (viewer.creator || mine.has(s.characterId)) && (
                    <MenuItem
                      className="text-danger"
                      onSelect={() => void removeSignUp(op.id, s.characterId)}
                    >
                      {t('fleets.signups.menu.remove')}
                    </MenuItem>
                  ),
                })}
              >
                {tr}
              </RowActionsMenu>
            )}
          />
        )}
      </Panel>
      {state !== 'done' && state !== 'cancelled' && waiting.length > 0 && (
        <Waitlist op={op} waiting={waiting} mine={mine} viewer={viewer} />
      )}
      {dialogs}
    </div>
  );
}
