import { useTranslation } from 'react-i18next';
import {
  Button,
  DataTable,
  MenuItem,
  Panel,
  Popover,
  PopoverContent,
  PopoverTrigger,
  RowActionsMenu,
  type DataTableColumn,
} from '@/components/ui';
import { fleetLength } from '@/engine/fleets/opView';
import { overLimit, type FleetViewer } from '@/engine/fleets/ops';
import { pilotEft } from '@/engine/fleets/pilotFit';
import type { FleetOp, FleetWaiter } from '@/engine/fleets/types';
import { MINUTE_MS } from '@/lib/age';
import { writeToClipboard } from '@/lib/clipboard';
import { useTicker } from '@/lib/ticker';
import { useIsPhone } from '@/lib/useIsPhone';
import { joinWaitlist, leaveWaitlist, removeSignUp } from '../fleetStore';
import { FitMarks } from '../FitMarks';
import { PilotName, ShipName, SkillCheck } from './parts';
import { skillRank } from './skillRank';
import { PublicCheckCard } from './PublicCheckCard';
import { usePilotDialogs } from './PilotDialogs';
import { useHullNames, useStandings } from './useOpData';
import { usePhoneTable } from './usePhoneTable';
import { useRosterFilter } from './useRosterFilter';

function ChecksButton({ waiter }: { waiter: FleetWaiter }) {
  const { t } = useTranslation();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm">{t('fleets.signups.menu.publicChecks')}</Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={8}
        aria-label={t('fleets.signups.dialog.checks', { name: waiter.name })}
        className="max-h-[var(--radix-popover-content-available-height)] w-80 max-w-[calc(100vw-1rem)] p-3"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus();
        }}
      >
        <PublicCheckCard pilotId={waiter.characterId} name={waiter.name} />
      </PopoverContent>
    </Popover>
  );
}

export function Waitlist({
  op,
  waiting,
  mine,
  viewer,
}: {
  op: FleetOp;
  waiting: readonly FleetWaiter[];
  mine: ReadonlySet<number>;
  viewer: FleetViewer;
}) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const now = useTicker(MINUTE_MS);
  const shipName = useHullNames(op);
  const standings = useStandings(waiting.map((w) => w.characterId));
  const { menuItems, dialogs } = usePilotDialogs(op);
  const manages = viewer.creator || viewer.boss;
  const oldest = Math.min(...waiting.map((w) => w.at));
  const waited = (at: number) => fleetLength(Math.max(0, now - at));

  const moveToTop = (waiter: FleetWaiter) =>
    void joinWaitlist(op.id, { ...waiter, at: oldest - 1 });
  const remove = async (characterId: number) => {
    await leaveWaitlist(op.id, characterId);
    if (overLimit(op.signUps, op.pilotLimit).some((s) => s.characterId === characterId)) {
      await removeSignUp(op.id, characterId);
    }
  };

  const ship = (w: FleetWaiter) => (
    <ShipName typeId={w.shipTypeId} name={shipName(w.shipTypeId)} eft={pilotEft(op, w)} />
  );
  const columns: DataTableColumn<FleetWaiter>[] = [
    {
      id: 'pilot',
      header: t('fleets.signups.pilot'),
      primary: true,
      sortValue: (w) => w.name,
      render: (w) => (
        <span className="inline-flex items-center gap-2">
          <span className="text-text-dim tabular-nums">{waiting.indexOf(w) + 1}</span>
          <PilotName
            characterId={w.characterId}
            name={w.name}
            standing={standings?.get(w.characterId)}
            detail={
              phone ? (
                <>
                  <span className="basis-full">
                    {t(`fleets.op.role.${w.role}`)} · {ship(w)}
                  </span>
                  <FitMarks op={op} pilot={w} />
                  <SkillCheck op={op} pilot={w} own={mine.has(w.characterId)} />
                </>
              ) : undefined
            }
          />
        </span>
      ),
    },
    {
      id: 'role',
      header: t('fleets.signups.role'),
      phoneHidden: true,
      sortValue: (w) => t(`fleets.op.role.${w.role}`),
      render: (w) => t(`fleets.op.role.${w.role}`),
    },
    {
      id: 'ship',
      header: t('fleets.signups.ship'),
      phoneHidden: true,
      sortValue: (w) => shipName(w.shipTypeId),
      render: (w) => (
        <span className="inline-flex items-center gap-1.5">
          {ship(w)}
          <FitMarks op={op} pilot={w} />
        </span>
      ),
    },
    {
      id: 'fit',
      header: t('fleets.signups.fitCheck'),
      phoneHidden: true,
      sortValue: skillRank,
      render: (w) => <SkillCheck op={op} pilot={w} own={mine.has(w.characterId)} />,
    },
    {
      id: 'waited',
      header: t('fleets.waitlist.waiting'),
      align: 'right',
      cardCorner: true,
      sortValue: (w) => -w.at,
      render: (w) => waited(w.at),
    },
    ...(manages
      ? [
          {
            id: 'actions',
            header: t('fleets.waitlist.actions'),
            align: 'right' as const,
            stackEdge: 'below' as const,
            render: (w: FleetWaiter) => (
              <span className="inline-flex flex-wrap items-center gap-2 sm:justify-end">
                <ChecksButton waiter={w} />
                <Button
                  size="sm"
                  onClick={() => void writeToClipboard(w.name).catch(() => undefined)}
                >
                  {t('fleets.signups.menu.copyName')}
                </Button>
              </span>
            ),
          },
        ]
      : []),
  ];
  const { shown, bar } = useRosterFilter(
    waiting,
    (w) => w.name,
    (w) => w.role
  );
  const { table, picker } = usePhoneTable(columns, shown, {
    columnId: 'waited',
    direction: 'desc',
  });

  return (
    <Panel
      title={t('fleets.waitlist.title')}
      meta={t('fleets.waitlist.meta', { count: waiting.length, longest: waited(oldest) })}
      actions={picker}
      padded={false}
    >
      {viewer.boss && (
        <p className="px-3 py-2 text-xs text-text-dim">{t('fleets.waitlist.inviteHint')}</p>
      )}
      {bar(null)}
      <DataTable
        {...table}
        label={t('fleets.waitlist.title')}
        stackLayout="dense"
        rowKey={(w) => w.characterId}
        rowMoreActions
        rowContextMenu={(w, tr) => (
          <RowActionsMenu
            name={w.name}
            modal={false}
            linksKeepBrowserMenu
            items={menuItems(w, {
              checks: manages,
              extra: (manages || mine.has(w.characterId)) && (
                <>
                  {manages && (
                    <MenuItem onSelect={() => moveToTop(w)}>
                      {t('fleets.waitlist.moveToTop')}
                    </MenuItem>
                  )}
                  <MenuItem className="text-danger" onSelect={() => void remove(w.characterId)}>
                    {t('fleets.waitlist.remove')}
                  </MenuItem>
                </>
              ),
            })}
          >
            {tr}
          </RowActionsMenu>
        )}
      />
      {dialogs}
    </Panel>
  );
}
