import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import {
  Button,
  buttonClassName,
  DataTable,
  DropdownMenuItem,
  EmptyState,
  entityLinkClassName,
  FilterChip,
  HeaderMoreMenu,
  MenuItem,
  MenuSeparator,
  PageHeader,
  Panel,
  RowActionsMenu,
  Spinner,
  TabPanel,
  Tabs,
  useOpenAfterMenu,
  useTabsId,
  type DataTableColumn,
} from '@/components/ui';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Pill } from '@/components/ui/Pill';
import { db } from '@/db';
import { inFleetNow } from '@/engine/fleets/attendance';
import { opInvolves, opState, opSummary, waitlistOf } from '@/engine/fleets/ops';
import { trackingView } from '@/engine/fleets/opView';
import type { FleetAudienceKind, FleetOp, FleetOpState } from '@/engine/fleets/types';
import {
  CharacterFilterControl,
  type CharacterScopeChoice,
} from '@/features/character/CharacterFilterControl';
import { useCharacters } from '@/features/character/useCharacters';
import { useFleetCommand } from '@/features/fleets/fleetCommandStore';
import { FleetOpDialog } from '@/features/fleets/FleetOpDialog';
import { TRACKING_TONE } from '@/features/fleets/trackingTone';
import { FleetSettingsForm } from '@/features/fleets/reimbursement/FleetSettingsForm';
import { PageSettingsButton } from '@/features/settings/PageSettingsModal';
import { cancelOp, useFleetOps, type FleetOpDraft } from '@/features/fleets/fleetStore';
import { StatePill } from '@/features/fleets/op/parts';
import { usePhoneTable } from '@/features/fleets/op/usePhoneTable';
import { audienceLabel, formatOpStart, shareLinkFor } from '@/features/fleets/opText';
import {
  FLEET_PAYOUTS_PATH,
  FLEET_STATS_PATH,
  useEmptyFleetPaths,
} from '@/features/fleets/useEmptyFleetPaths';
import { writeToClipboard } from '@/lib/clipboard';
import { MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';
import { useTimeZone } from '@/lib/timeFormat';
import { useIsPhone } from '@/lib/useIsPhone';
import { useActiveCharacter } from '@/stores/activeCharacter';

type ListTab = 'upcoming' | 'live' | 'past';

const AUDIENCES: readonly FleetAudienceKind[] = [
  'private',
  'community',
  'corp',
  'alliance',
  'link',
];

const TAB_STATES: Record<ListTab, readonly FleetOpState[]> = {
  upcoming: ['planned'],
  live: ['live'],
  past: ['done', 'cancelled'],
};

const LIST_TABS: readonly ListTab[] = ['upcoming', 'live', 'past'];

const hrefFor = (op: FleetOp) => `/fleets/${op.id}`;

function copyOfDraft(op: FleetOp): Partial<FleetOpDraft> {
  return {
    name: op.name,
    type: op.type,
    audience: op.audience,
    formUp: op.formUp,
    briefing: op.briefing,
    fits: op.fits,
    takesSignUps: op.takesSignUps,
    hasWaitlist: op.hasWaitlist,
    pilotLimit: op.pilotLimit,
  };
}

export function Fleets() {
  const { t } = useTranslation();
  const tabsId = useTabsId();
  const navigate = useNavigate();
  const phone = useIsPhone();
  const timeZone = useTimeZone();
  const characters = useCharacters();
  const active = useActiveCharacter((state) => state.activeCharacterId);
  const ops = useFleetOps();
  const emptyPaths = useEmptyFleetPaths();
  const runFleetCommand = useFleetCommand((state) => state.run);
  const trackMine = () => runFleetCommand({ kind: 'track' });
  const afterMenu = useOpenAfterMenu();
  const now = useTicker(MINUTE_MS / 4);
  const corporationId = useLiveQuery(
    async () => (active === null ? undefined : (await db.characters.get(active))?.corporationId),
    [active]
  );
  const [scope, setScope] = useState<CharacterScopeChoice>('all');
  const [picked, setTab] = useState<ListTab | null>(null);
  const [audiences, setAudiences] = useState<ReadonlySet<FleetAudienceKind>>(new Set());
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<FleetOp | null>(null);
  const [duplicating, setDuplicating] = useState<FleetOp | null>(null);
  const [cancelling, setCancelling] = useState<FleetOp | null>(null);

  const mine = new Set(characters.map((c) => c.characterId));
  const scoped = (ops ?? []).filter((op) => {
    if (scope === 'corporation') {
      return op.audience.kind === 'corp' && op.audience.id === String(corporationId);
    }
    return scope === 'all' || (active !== null && opInvolves(op, new Set([active])));
  });
  const inTab = (tab: ListTab) => {
    const rows = scoped.filter((op) => TAB_STATES[tab].includes(opState(op)));
    return tab === 'past' ? rows.reverse() : rows;
  };
  const shownTabs = LIST_TABS.filter((tab) => inTab(tab).length > 0);
  const tab = picked !== null && shownTabs.includes(picked) ? picked : (shownTabs[0] ?? 'upcoming');
  const inCurrent = inTab(tab);
  const rows = inCurrent.filter((op) => audiences.size === 0 || audiences.has(op.audience.kind));
  const hasStats = !emptyPaths.includes(FLEET_STATS_PATH);
  const hasPayouts = !emptyPaths.includes(FLEET_PAYOUTS_PATH);

  const trackingPill = (op: FleetOp) => {
    if (opState(op) !== 'live' || !mine.has(op.bossId)) return null;
    const view = trackingView(op, now);
    if (view === 'running') return null;
    return <Pill tone={TRACKING_TONE[view]}>{t(`fleets.op.tracking.label.${view}`)}</Pill>;
  };

  const countFor = (op: FleetOp) => {
    if (tab === 'upcoming') return op.signUps.length;
    return tab === 'live' ? inFleetNow(op.attendance).length : opSummary(op).pilots;
  };
  const countHeader = t(`fleets.list.count.${tab}`);
  const fitsLabel = (op: FleetOp) => {
    const [first, ...rest] = op.fits;
    if (!first) return t('fleets.list.anyShip');
    return rest.length === 0
      ? first.name
      : t('fleets.list.fitsMore', { name: first.name, number: rest.length });
  };

  const columns: DataTableColumn<FleetOp>[] = [
    {
      id: 'title',
      header: t('fleets.list.column.op'),
      primary: true,
      sortValue: (op) => op.name.toLowerCase(),
      render: (op) => (
        <span className="inline-flex flex-wrap items-center gap-2">
          <Link to={hrefFor(op)} className={entityLinkClassName('font-semibold')}>
            {op.name}
          </Link>
          {opState(op) !== 'planned' && <StatePill state={opState(op)} />}
          {trackingPill(op)}
        </span>
      ),
    },
    {
      id: 'start',
      header: t('fleets.list.column.starts'),
      sortValue: (op) => op.startsAt,
      render: (op) => formatOpStart(op.startsAt, timeZone, t),
    },
    {
      id: 'audience',
      header: t('fleets.list.column.audience'),
      sortValue: (op) => audienceLabel(op.audience, t),
      render: (op) =>
        phone ? audienceLabel(op.audience, t) : <Pill>{audienceLabel(op.audience, t)}</Pill>,
    },
    {
      id: 'fc',
      header: t('fleets.list.column.runBy'),
      phoneHidden: true,
      sortValue: (op) => op.bossName,
      render: (op) => op.bossName,
    },
    {
      id: 'doctrine',
      header: t('fleets.list.column.doctrine'),
      phoneHidden: true,
      sortValue: fitsLabel,
      render: fitsLabel,
    },
    {
      id: 'count',
      header: countHeader,
      align: 'right',
      stackAffix: { after: ` ${t(`fleets.list.countAfter.${tab}`)}` },
      sortValue: countFor,
      render: countFor,
    },
    ...(tab === 'live'
      ? [
          {
            id: 'waiting',
            header: t('fleets.list.column.waiting'),
            align: 'right' as const,
            stackAffix: { after: ` ${t('fleets.list.countAfter.waiting')}` },
            sortValue: (op: FleetOp) => waitlistOf(op).length,
            render: (op: FleetOp) => waitlistOf(op).length,
          },
        ]
      : []),
  ];
  const { table, picker } = usePhoneTable(columns, rows);

  const toggle = (kind: FleetAudienceKind) =>
    setAudiences((current) => {
      const next = new Set(current);
      if (!next.delete(kind)) next.add(kind);
      return next;
    });

  const settingsButton = (
    <PageSettingsButton pageName={t('nav.fleets')} section="fleets">
      <FleetSettingsForm />
    </PageSettingsButton>
  );
  const newButton = (
    <Button variant="primary" size={phone ? 'sm' : 'md'} onClick={() => setCreating(true)}>
      {t(phone ? 'fleets.list.newShort' : 'fleets.list.new')}
    </Button>
  );

  return (
    <div className="mx-auto max-w-page space-y-4">
      <PageHeader
        title={t('nav.fleets')}
        scope={
          <CharacterFilterControl
            activeCharacterId={active}
            value={scope}
            onChange={setScope}
            characterCount={characters.length}
            corporation
          />
        }
        actions={
          phone ? (
            <>
              {newButton}
              {settingsButton}
              <HeaderMoreMenu onCloseAutoFocus={afterMenu.onCloseAutoFocus}>
                <DropdownMenuItem onSelect={() => afterMenu.run(trackMine, { keepFocus: true })}>
                  {t('fleets.list.trackMine')}
                </DropdownMenuItem>
                {hasPayouts && (
                  <DropdownMenuItem onSelect={() => void navigate(FLEET_PAYOUTS_PATH)}>
                    {t('fleets.list.payouts')}
                  </DropdownMenuItem>
                )}
                {hasStats && (
                  <DropdownMenuItem onSelect={() => void navigate(FLEET_STATS_PATH)}>
                    {t('fleets.list.stats')}
                  </DropdownMenuItem>
                )}
              </HeaderMoreMenu>
            </>
          ) : (
            <>
              {hasPayouts && (
                <Link to={FLEET_PAYOUTS_PATH} className={buttonClassName({})}>
                  {t('fleets.list.payouts')}
                </Link>
              )}
              {hasStats && (
                <Link to={FLEET_STATS_PATH} className={buttonClassName({})}>
                  {t('fleets.list.stats')}
                </Link>
              )}
              <Button onClick={trackMine}>{t('fleets.list.trackMine')}</Button>
              {newButton}
              {settingsButton}
            </>
          )
        }
      />
      {shownTabs.length > 0 && (
        <Tabs
          tabsId={tabsId}
          label={t('fleets.list.tabsLabel')}
          value={tab}
          onChange={(id) => setTab(id as ListTab)}
          tabs={shownTabs.map((id) => ({
            id,
            label: t(`fleets.list.tab.${id}`),
            ...(id === 'past' ? {} : { count: inTab(id).length }),
          }))}
        />
      )}
      <TabPanel tabsId={tabsId} tabId={tab} className="space-y-3">
        {scoped.length > 0 && (
          <div
            role="group"
            aria-label={t('fleets.list.column.audience')}
            className="flex flex-wrap gap-2"
          >
            {AUDIENCES.map((kind) => (
              <FilterChip
                key={kind}
                label={t(`fleets.list.filter.${kind}`)}
                selected={audiences.has(kind)}
                onToggle={() => toggle(kind)}
              />
            ))}
            {rows.length > 1 && picker}
          </div>
        )}
        {ops === undefined ? (
          <Spinner label={t('common.loading')} showLabel />
        ) : rows.length === 0 ? (
          <Panel>
            {inCurrent.length === 0 ? (
              <EmptyState title={t('fleets.list.empty')} hint={t('fleets.list.emptyHint')} />
            ) : (
              <EmptyState
                title={t('fleets.list.nothingMatches')}
                action={
                  <Button onClick={() => setAudiences(new Set())}>
                    {t('fleets.list.clearFilter')}
                  </Button>
                }
              />
            )}
          </Panel>
        ) : (
          <Panel padded={false}>
            <DataTable
              {...table}
              label={t('fleets.list.tableLabel')}
              stackLayout="dense"
              rowKey={(op) => op.id}
              rowHref={hrefFor}
              onRowClick={(op) => void navigate(hrefFor(op))}
              rowMoreActions
              rowContextMenu={(op, tr) => {
                const creator = mine.has(op.characterId);
                const open = opState(op) === 'planned' || opState(op) === 'live';
                if (!creator && op.audience.kind !== 'link') return tr;
                return (
                  <RowActionsMenu
                    name={op.name}
                    modal={false}
                    items={
                      <>
                        {creator && (
                          <MenuItem onSelect={() => setEditing(op)}>
                            {t('fleets.list.edit')}
                          </MenuItem>
                        )}
                        <MenuItem onSelect={() => setDuplicating(op)}>
                          {t('fleets.list.duplicate')}
                        </MenuItem>
                        {op.audience.kind === 'link' && (
                          <MenuItem onSelect={() => void writeToClipboard(shareLinkFor(op.id))}>
                            {t('fleets.list.copyLink')}
                          </MenuItem>
                        )}
                        {creator && opState(op) === 'done' && (
                          <MenuItem
                            onSelect={() => void navigate(`/fleets/payouts?split=${op.id}`)}
                          >
                            {t('fleets.list.splitPayout')}
                          </MenuItem>
                        )}
                        {creator && open && (
                          <>
                            <MenuSeparator />
                            <MenuItem className="text-danger" onSelect={() => setCancelling(op)}>
                              {t('fleets.list.cancelOp')}
                            </MenuItem>
                          </>
                        )}
                      </>
                    }
                  >
                    {tr}
                  </RowActionsMenu>
                );
              }}
            />
          </Panel>
        )}
      </TabPanel>
      <FleetOpDialog
        open={creating || editing !== null || duplicating !== null}
        op={editing ?? undefined}
        initial={duplicating ? copyOfDraft(duplicating) : undefined}
        onClose={() => {
          setCreating(false);
          setEditing(null);
          setDuplicating(null);
        }}
        onSaved={(id) => {
          if (!editing) void navigate(`/fleets/${id}`);
        }}
      />
      <ConfirmDialog
        open={cancelling !== null}
        title={t('fleets.list.cancelTitle', { name: cancelling?.name ?? '' })}
        body={t('fleets.list.cancelBody')}
        actionLabel={t('fleets.list.cancelOp')}
        cancelLabel={t('fleets.list.keepOp')}
        onClose={() => setCancelling(null)}
        onConfirm={() => cancelOp(cancelling!.id, Date.now())}
      />
    </div>
  );
}
