import { useMemo, useState, type ReactNode } from 'react';
import { useHasPilotData } from './pilotDataContext';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import {
  Button,
  Caret,
  EmptyState,
  entityLinkClassName,
  FilterBar,
  FilterChip,
  FilterField,
  IconButton,
  Popover,
  PopoverContent,
  PopoverTrigger,
  SegmentedControl,
  Tooltip,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import {
  focusRingClassName,
  focusRingInsetClassName,
  interactiveClassName,
  rowInteractiveClassName,
  selectedRowClassName,
} from '@/components/ui/controlStyles';
import { romanLevel } from '@/engine/projection';
import type { ShipTreeHullStatus } from '@/engine/shipTree/types';
import { cx } from '@/lib/cx';
import { useIsNarrow } from '@/lib/useIsNarrow';
import { useIsPhone } from '@/lib/useIsPhone';
import type { ShipTreeShip } from '@/sde/types';
import { IsisThumb } from './IsisTile';
import { Legend } from './Legend';
import { MapSearch } from './MapSearch';
import { SkillBlocks } from './SkillBlocks';
import { classSkillTitle } from './classSkillTitle';
import { flyLabel } from './flyLabel';
import { classIconUrl, factionEmblemUrl } from './shipTreeAssets';
import {
  activeShipTreeFilters,
  allSectionIds,
  factionNameOf,
  flyableCount,
  flyStateCounts,
  hullMatches,
  inGameFactionOrder,
  isShipTreeFiltered,
  ladderSections,
  sectionPath,
  MASTERY_TIERS,
  masteryCounts,
  NO_SHIP_TREE_FILTER,
  type FlyState,
  type LadderSection,
  type ShipTreeFilter,
} from './shipTreeModel';
import type { FactionTree } from './useFactionTree';
import type { ShipTreeSource } from './useShipTreeData';

interface LadderProps {
  source: ShipTreeSource;
  tree: FactionTree;
  filter: ShipTreeFilter;
  onFilter: (next: ShipTreeFilter) => void;
  factionMatches: ReadonlyMap<number, number> | undefined;
  factionBar: ReactNode;
  selectedTypeID: number | null;
  onFaction: (factionID: number) => void;
  onOpenShip: (ship: ShipTreeShip) => void;
  viewSwitch: ReactNode;
}

export function ShipTreeLadder({
  source,
  tree,
  filter,
  onFilter,
  factionMatches,
  factionBar,
  selectedTypeID,
  onFaction,
  onOpenShip,
  viewSwitch,
}: LadderProps) {
  const { t } = useTranslation();
  const { data, statuses } = source;
  const narrow = useIsNarrow();
  const sheetWindow = useIsPhone();
  const filtered = isShipTreeFiltered(filter);

  const sections = useMemo(() => ladderSections(tree.defs), [tree.defs]);
  const sectionIds = useMemo(() => allSectionIds(sections), [sections]);
  const omegaChips = useMemo(
    () => new Set(tree.layout.omegas.map((o) => o.classId)),
    [tree.layout]
  );
  const factionShips = useMemo(
    () => data.ships.filter((s) => s.factionID === tree.factionID),
    [data, tree.factionID]
  );
  const flyCounts = flyStateCounts(factionShips, statuses);
  const tierCounts = masteryCounts(factionShips, statuses);

  const openKey = `${tree.factionID}|${filter.fly}|${[...filter.mastery].sort().join(',')}`;
  const startOpen = (): ReadonlySet<number> =>
    new Set(filtered ? sectionIds : sections.map((s) => s.def.id));
  const [openState, setOpenState] = useState(() => ({ key: openKey, ids: startOpen() }));
  if (openState.key !== openKey) setOpenState({ key: openKey, ids: startOpen() });
  const userOpen: ReadonlySet<number> = openState.key === openKey ? openState.ids : startOpen();
  const setUserOpen = (ids: ReadonlySet<number>) => setOpenState({ key: openKey, ids });

  const visible = (s: ShipTreeShip) =>
    s.typeID === selectedTypeID || hullMatches(statuses.get(s.typeID), filter);
  const shown = sections.filter((section) => hasVisible(section, tree, visible));

  const [goTo, setGoTo] = useState<ShipTreeShip | null>(null);
  const goToHere = goTo !== null && goTo.factionID === tree.factionID;
  const goToPath = goToHere ? sectionPath(sections, goTo.treeGroupID) : [];
  if (goToPath.some((id) => !userOpen.has(id)))
    setOpenState({ key: openKey, ids: new Set([...userOpen, ...goToPath]) });
  if (
    goTo &&
    (goTo.typeID !== selectedTypeID ||
      (goToHere &&
        (goToPath.length === 0 ||
          !(tree.hulls.get(goTo.treeGroupID) ?? []).some((s) => s.typeID === goTo.typeID))))
  )
    setGoTo(null);
  const scrollToTypeID = goToHere && goToPath.every((id) => userOpen.has(id)) ? goTo.typeID : null;
  const scrollToRow = (row: HTMLElement | null) => {
    if (!row) return;
    row.scrollIntoView({ block: sheetWindow ? 'start' : 'center' });
    setGoTo(null);
  };
  const pick = (ship: ShipTreeShip) => {
    setGoTo(ship);
    if (ship.factionID !== tree.factionID) onFaction(ship.factionID);
    onOpenShip(ship);
  };
  const search = (
    <MapSearch
      data={data}
      statuses={statuses}
      onPick={pick}
      className={narrow ? 'min-w-0 flex-1' : 'w-72'}
    />
  );
  const expandCollapse = (
    <>
      <IconButton
        icon={<Icon.ExpandAll />}
        label={t('ships.tree.expandAll')}
        onClick={() => setUserOpen(new Set(sectionIds))}
      />
      <IconButton
        icon={<Icon.CollapseAll />}
        label={t('ships.tree.collapseAll')}
        onClick={() => setUserOpen(new Set())}
      />
    </>
  );

  return (
    <div className="space-y-3">
      {narrow && (
        <div className="flex items-center gap-2">
          <span className="shrink-0">{viewSwitch}</span>
          <span className="flex-1" />
          <LegendPopover />
        </div>
      )}
      <FilterBar<ShipTreeFilter>
        value={filter}
        onChange={onFilter}
        active={activeShipTreeFilters(filter, t)}
        resultCount={factionMatches ? (factionMatches.get(tree.factionID) ?? 0) : flyCounts.all}
        title={t('ships.tree.filtersTitle')}
        search={
          narrow ? (
            search
          ) : (
            <>
              {viewSwitch}
              {search}
            </>
          )
        }
        trailing={
          narrow ? (
            expandCollapse
          ) : (
            <>
              {expandCollapse}
              <span className="flex-1" />
              <LegendPopover />
            </>
          )
        }
      >
        {(draft, setDraft) => (
          <TreeFilterFields
            draft={draft}
            setDraft={setDraft}
            flyCounts={flyCounts}
            tierCounts={tierCounts}
            masteriesUnavailable={source.masteriesStatus !== 'loaded'}
          />
        )}
      </FilterBar>
      {factionBar}
      <div className="space-y-1 rounded-xs border border-line bg-panel p-3">
        {shown.length > 0 ? (
          shown.map((section) => (
            <LadderClass
              key={section.def.id}
              section={section}
              depth={0}
              userOpen={userOpen}
              setUserOpen={setUserOpen}
              filter={filter}
              selectedTypeID={selectedTypeID}
              scrollToTypeID={scrollToTypeID}
              scrollToRow={scrollToRow}
              visible={visible}
              omegaChips={omegaChips}
              source={source}
              tree={tree}
              onFaction={onFaction}
              onOpenShip={onOpenShip}
            />
          ))
        ) : filtered ? (
          <NoFilterMatches
            factionName={factionNameOf(data.factions, tree.factionID)}
            others={inGameFactionOrder(data.factions).flatMap((f) => {
              const count = factionMatches?.get(f.id) ?? 0;
              return f.id !== tree.factionID && count > 0 ? [{ ...f, count }] : [];
            })}
            onFaction={onFaction}
            onClear={() => onFilter(NO_SHIP_TREE_FILTER)}
          />
        ) : (
          <p className="py-4 text-center text-sm text-text-dim">{t('ships.tree.noMatches')}</p>
        )}
      </div>
    </div>
  );
}

function LegendPopover() {
  const { t } = useTranslation();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button>
          {t('ships.tree.legendButton')}
          <Icon.Expanded />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label={t('ships.tree.legendButton')} className="p-3">
        <Legend className="flex-col items-start" />
      </PopoverContent>
    </Popover>
  );
}

function TreeFilterFields({
  draft,
  setDraft,
  flyCounts,
  tierCounts,
  masteriesUnavailable,
}: {
  draft: ShipTreeFilter;
  setDraft: (next: ShipTreeFilter) => void;
  flyCounts: Record<FlyState, number>;
  tierCounts: readonly number[];
  masteriesUnavailable: boolean;
}) {
  const { t } = useTranslation();
  const narrow = useIsNarrow();
  const reason = masteriesUnavailable
    ? t('ships.tree.mastery.unavailable')
    : draft.fly === 'cantFly'
      ? t('ships.tree.mastery.needsCanFly')
      : undefined;
  const toggle = (tier: number) => {
    const next = new Set(draft.mastery);
    if (!next.delete(tier)) next.add(tier);
    setDraft({ ...draft, mastery: next });
  };
  return (
    <>
      <FilterField label={t('ships.tree.fly.label')} stretch={false}>
        <SegmentedControl<FlyState>
          fill={narrow}
          label={t('ships.tree.fly.label')}
          options={[
            { value: 'all', label: t('ships.tree.fly.all', { n: flyCounts.all }) },
            { value: 'canFly', label: t('ships.tree.fly.canFly', { n: flyCounts.canFly }) },
            { value: 'cantFly', label: t('ships.tree.fly.cantFly', { n: flyCounts.cantFly }) },
          ]}
          value={draft.fly}
          onChange={(fly) => setDraft({ ...draft, fly })}
        />
      </FilterField>
      <FilterField label={t('ships.tree.mastery.label')} stretch={false}>
        <div
          role="group"
          aria-label={t('ships.tree.mastery.label')}
          className="flex flex-wrap items-center gap-1"
        >
          {MASTERY_TIERS.map((tier) => (
            <FilterChip
              key={tier}
              size="md"
              label={tier === 0 ? t('ships.tree.mastery.none') : romanLevel(tier)}
              count={tierCounts[tier]}
              countLabel={t('ships.tree.mastery.count', { count: tierCounts[tier] })}
              selected={draft.mastery.has(tier)}
              onToggle={() => toggle(tier)}
              disabled={reason !== undefined}
              tooltip={reason}
            />
          ))}
        </div>
      </FilterField>
    </>
  );
}

const jumpChipClassName = cx(
  'flex min-h-7 items-center gap-1 rounded-xs border border-line px-1.5 py-0.5 text-xs hover:border-line-bright hover:bg-panel-2 active:bg-panel',
  interactiveClassName,
  focusRingClassName
);

function NoFilterMatches({
  factionName,
  others,
  onFaction,
  onClear,
}: {
  factionName: string;
  others: readonly { id: number; name: string; count: number }[];
  onFaction: (factionID: number) => void;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  return (
    <EmptyState
      title={t('ships.tree.noFactionMatches', { faction: factionName })}
      hint={others.length > 0 ? t('ships.tree.otherFactionsMatch') : undefined}
      action={
        <div className="flex flex-wrap items-center justify-center gap-1">
          {others.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onFaction(f.id)}
              className={cx(jumpChipClassName, 'min-h-9 px-2')}
            >
              {f.name}
              <span className="tabular-nums opacity-80" aria-hidden="true">
                {f.count}
              </span>
              <span className="sr-only">{t('ships.tree.matchCount', { count: f.count })}</span>
            </button>
          ))}
          <Button size="sm" onClick={onClear}>
            {t('common.resetFilters')}
          </Button>
        </div>
      }
    />
  );
}

function hasVisible(
  section: LadderSection,
  tree: FactionTree,
  visible: (s: ShipTreeShip) => boolean
): boolean {
  return (
    (tree.hulls.get(section.def.id) ?? []).some(visible) ||
    section.children.some((c) => hasVisible(c, tree, visible))
  );
}

function rowLabel(t: TFunction, status: ShipTreeHullStatus | undefined): string {
  return status?.canFly && status.mastery > 0
    ? t('ships.tree.rowMastery', { level: romanLevel(status.mastery) })
    : flyLabel(t, status);
}

function LadderClass({
  section,
  depth,
  userOpen,
  setUserOpen,
  filter,
  selectedTypeID,
  scrollToTypeID,
  scrollToRow,
  visible,
  omegaChips,
  source,
  tree,
  onFaction,
  onOpenShip,
}: {
  section: LadderSection;
  depth: number;
  userOpen: ReadonlySet<number>;
  setUserOpen: (ids: ReadonlySet<number>) => void;
  filter: ShipTreeFilter;
  selectedTypeID: number | null;
  scrollToTypeID: number | null;
  scrollToRow: (row: HTMLElement | null) => void;
  visible: (s: ShipTreeShip) => boolean;
  omegaChips: ReadonlySet<number>;
  source: ShipTreeSource;
  tree: FactionTree;
  onFaction: (factionID: number) => void;
  onOpenShip: (ship: ShipTreeShip) => void;
}) {
  const { t } = useTranslation();
  const { data, statuses, trainedLevel, skillName } = source;
  const hasPilot = useHasPilotData();
  const id = section.def.id;
  const group = tree.group(id);
  const all = tree.hulls.get(id) ?? [];
  const ships = all.filter(visible);
  const children = section.children.filter((c) => hasVisible(c, tree, visible));
  const unlocked = tree.unlocked(id);
  const { flyable, total } = flyableCount(all, statuses);
  const matched = all.filter((s) => hullMatches(statuses.get(s.typeID), filter)).length;
  const skills = (group?.prereqsByFaction[String(tree.factionID)] ?? []).filter((p) => p.display);
  const empires = [...tree.parentEmpires(id)].reverse();
  const name = group?.name ?? '';
  const isOpen = userOpen.has(id);

  return (
    <details
      open={isOpen}
      onToggle={(e) => {
        const open = e.currentTarget.open;
        if (open === userOpen.has(id)) return;
        const next = new Set(userOpen);
        if (open) next.add(id);
        else next.delete(id);
        setUserOpen(next);
      }}
      data-class={id}
      data-unlocked={unlocked}
      className={cx(depth > 0 && 'ml-4 border-l border-line pl-3')}
    >
      <summary
        className={cx(
          'flex min-h-9 cursor-pointer flex-wrap items-center gap-x-2 gap-y-1 py-1.5',
          rowInteractiveClassName,
          focusRingInsetClassName
        )}
      >
        <Caret expanded={isOpen} />
        {omegaChips.has(id) && (
          <Tooltip content={t('ships.tree.omega')}>
            <span tabIndex={0} className="isis-omega-chip" data-omega="true">
              <span>Ω</span>
            </span>
          </Tooltip>
        )}
        <Tooltip content={classSkillTitle(t, name, skills, trainedLevel, skillName)}>
          <span tabIndex={0} className={cx('isis-icon isis-class-mini', !unlocked && 'locked')}>
            <img
              src={classIconUrl(group?.icon ?? '')}
              alt=""
              draggable={false}
              loading="lazy"
              decoding="async"
            />
          </span>
        </Tooltip>
        <span
          className={cx(
            'text-xs font-semibold tracking-widest uppercase',
            unlocked ? 'text-text' : 'text-text-dim'
          )}
        >
          {name}
        </span>
        <span className="ml-auto flex shrink-0 items-center gap-2">
          <span className="flex items-center gap-0.5">
            <SkillBlocks skills={skills} trainedLevel={trainedLevel} />
          </span>
          <span className="text-xs text-text-dim tabular-nums">
            {isShipTreeFiltered(filter)
              ? t('ships.tree.matchesOfTotal', { n: matched, total })
              : hasPilot
                ? t('ships.tree.flyableOfTotal', { flyable, total })
                : total}
          </span>
        </span>
      </summary>
      {empires.length === 2 && (
        <p className="mb-1 flex flex-wrap items-center gap-1 text-xs text-text-dim">
          <span>{t('ships.tree.needs')}</span>
          {empires.map((fid, i) => {
            const emblem = factionEmblemUrl(fid);
            const factionName = factionNameOf(data.factions, fid);
            return (
              <span key={fid} className="flex items-center gap-1">
                {i > 0 && <span aria-hidden="true">·</span>}
                <button
                  type="button"
                  onClick={() => onFaction(fid)}
                  aria-label={t('ships.tree.switchFaction', { name: factionName })}
                  className={entityLinkClassName('flex min-h-7 items-center gap-1')}
                >
                  {emblem && (
                    <img
                      src={emblem}
                      alt=""
                      width={14}
                      height={14}
                      loading="lazy"
                      decoding="async"
                    />
                  )}
                  {factionName}
                </button>
              </span>
            );
          })}
        </p>
      )}
      <ul className="divide-y divide-line/60">
        {ships.map((s) => {
          const status = statuses.get(s.typeID);
          return (
            <li key={s.typeID}>
              <button
                type="button"
                data-ship={s.typeID}
                ref={s.typeID === scrollToTypeID ? scrollToRow : undefined}
                aria-current={s.typeID === selectedTypeID ? 'true' : undefined}
                onClick={() => onOpenShip(s)}
                className={cx(
                  'group flex w-full scroll-mt-4 items-center gap-2 border-l-2 border-l-transparent px-1 py-1 text-left text-sm',
                  rowInteractiveClassName,
                  focusRingInsetClassName,
                  s.typeID === selectedTypeID && selectedRowClassName
                )}
              >
                <IsisThumb ship={s} status={status} />
                <span
                  className={cx(
                    'min-w-0 flex-1 truncate text-accent',
                    'underline decoration-transparent underline-offset-2 group-hover:decoration-current group-focus-visible:decoration-current',
                    !status?.canFly && 'opacity-70'
                  )}
                >
                  {s.name}
                </span>
                <span className="shrink-0 text-xs text-text-dim">
                  {hasPilot ? rowLabel(t, status) : ''}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {children.map((child) => (
        <LadderClass
          key={child.def.id}
          section={child}
          depth={depth + 1}
          userOpen={userOpen}
          setUserOpen={setUserOpen}
          filter={filter}
          selectedTypeID={selectedTypeID}
          scrollToTypeID={scrollToTypeID}
          scrollToRow={scrollToRow}
          visible={visible}
          omegaChips={omegaChips}
          source={source}
          tree={tree}
          onFaction={onFaction}
          onOpenShip={onOpenShip}
        />
      ))}
    </details>
  );
}
