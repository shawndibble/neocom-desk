import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { cx } from '@/lib/cx';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import {
  Button,
  CachedEmptyState,
  DataAgeBadge,
  EmptyState,
  FilterChip,
  InfoTooltip,
  IskAmount,
  Panel,
  buttonClassName,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { totalQuickWins } from '@/engine/pi/planAdvice';
import { formatDuration } from '@/lib/duration';
import { cadenceHours, useCadence, type PiCadenceDays } from '../cadencePref';
import { useShowAltColonies } from '../showAltColoniesPref';
import type { RosterCharacter } from '../roster';
import { PricesUnavailable } from '../PricesUnavailable';
import { EsiDidntAnswer } from '../EsiDidntAnswer';
import type { Snapshot } from './coloniesSnapshot';
import type { ColoniesModel } from './useColoniesModel';
import { AssumedCustomsNote } from '../AssumedCustomsNote';
import { assumedCustomsNames } from '../colonyCustoms';
import { statusFilterView, type CheckStatus, type ColonyCheckRow } from './coloniesModel';
import { ColonyListHeader, ColonyRowView } from './ColonyRowView';
import { PlanetImage } from '../PlanetImage';
import { TodayPanel } from './TodayPanel';
import { useHighlightParam } from '@/lib/useHighlightParam';
import { useScrollToRowKey } from '@/lib/useScrollToRowKey';
import { useHydratedStore } from '@/lib/useHydratedStore';

const PLAN_HREF = '/planetary-industry/plan';

interface ColoniesTabProps {
  characterId: number;
  snapshot: Snapshot | null;
  model: ColoniesModel;
  loading: boolean;
  error: unknown;
  linkedColonyId: number | null;
  onClearLinkedColony: () => void;
  onRetry: () => void;
}

function characterNames(characters: readonly RosterCharacter[]): string {
  return characters.map((character) => character.name).join(', ');
}

function CharacterGroupHeader({
  name,
  summary,
  makesPerDay,
  fetchedAt,
  onSwitch,
}: {
  name: string;
  summary?: string;
  makesPerDay?: number | null;
  fetchedAt?: Date;
  onSwitch?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div
      data-character-group-header
      className={cx(
        eyebrowClassName,
        'flex items-center justify-between gap-x-2 gap-y-1 border-b max-md:flex-wrap border-line bg-panel-2 px-3 py-1.5'
      )}
    >
      <div className="flex min-w-0 items-baseline gap-x-2 gap-y-0.5 max-md:flex-wrap">
        <span className="max-w-full truncate">{name}</span>
        {summary && (
          <span className="shrink-0 font-normal tracking-normal normal-case">{summary}</span>
        )}
        {makesPerDay != null && (
          <span className="font-normal tracking-normal whitespace-nowrap normal-case">
            <Trans
              i18nKey="pi.altColonies.makes"
              components={{ isk: <IskAmount value={makesPerDay} decimals={0} /> }}
            />
            <span className="ml-1">{t('pi.altColonies.notInPlan')}</span>
            <InfoTooltip
              className="ml-1 align-middle"
              label={t('pi.altColonies.notInPlanLabel')}
              content={t('pi.altColonies.notInPlanTooltip')}
            />
          </span>
        )}
      </div>
      {(fetchedAt || onSwitch) && (
        <div className="flex shrink-0 items-center gap-2">
          {fetchedAt && (
            <DataAgeBadge
              date={fetchedAt}
              className="shrink-0 font-normal tracking-normal normal-case"
            />
          )}
          {onSwitch && <SwitchToButton name={name} onSwitch={onSwitch} />}
        </div>
      )}
    </div>
  );
}

function SwitchToButton({ name, onSwitch }: { name: string; onSwitch: () => void }) {
  const { t } = useTranslation();
  return (
    <Button size="sm" className="min-h-9 shrink-0 md:min-h-0" onClick={onSwitch}>
      {t('pi.altColonies.switchTo', { name })}
    </Button>
  );
}

function NoColonies({ planHref }: { planHref: string }) {
  const { t } = useTranslation();
  const blurbs = [
    { icon: <Icon.Recent />, key: 'restart', help: 'piColonies.help.extractors' },
    { icon: <Icon.Container />, key: 'storage', help: 'piColonies.help.launchpad' },
    { icon: <Icon.PiCommandCenter />, key: 'health', help: 'piPlan.explainer.commandCenterBody' },
  ] as const;
  return (
    <Panel
      title={t('piColonies.emptyPanel')}
      meta={<span className="text-[0.6875rem] font-normal">0</span>}
      padded={false}
    >
      <EmptyState
        title={t('piColonies.emptyTitle')}
        hint={t('piColonies.emptyHint')}
        icon={
          <span className="flex gap-2">
            {(['barren', 'lava', 'temperate'] as const).map((type) => (
              <PlanetImage key={type} type={type} size={40} />
            ))}
            {[0, 1, 2].map((slot) => (
              <span
                key={slot}
                aria-hidden="true"
                className="size-10 rounded-full border border-dashed border-line-bright"
              />
            ))}
          </span>
        }
        action={
          <Link to={planHref} className={buttonClassName({ variant: 'primary' })}>
            {t('piColonies.emptyAction')}
            <Icon.Descend size={Icon.ICON_SIZE.sm} aria-hidden="true" />
          </Link>
        }
      />
      <ul className="grid divide-line border-t border-line md:grid-cols-3 md:divide-x max-md:divide-y">
        {blurbs.map(({ icon, key, help }) => (
          <li key={key} className="flex items-start gap-2 p-3 text-xs text-text-dim">
            <span aria-hidden="true" className="mt-0.5 shrink-0">
              {icon}
            </span>
            <span>
              <b className="block text-text">{t(`piColonies.blurb.${key}.title`)}</b>
              {t(`piColonies.blurb.${key}.body`)}{' '}
              <InfoTooltip
                label={t('common.aboutLabel', { label: t(`piColonies.blurb.${key}.term`) })}
                content={t(help)}
              />
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function ColoniesTab({
  characterId,
  snapshot: data,
  model,
  loading,
  error,
  linkedColonyId,
  onClearLinkedColony,
  onRetry,
}: ColoniesTabProps) {
  const { t } = useTranslation();
  const cadence = useCadence((state) => state.value);
  const { haulHours } = cadenceHours(cadence);
  const setCadence = useCadence((state) => state.setValue);
  const setActiveCharacter = useActiveCharacter((state) => state.setActiveCharacter);

  const showAltColonies = useShowAltColonies((state) => state.value);
  const setShowAltColonies = useShowAltColonies((state) => state.setValue);
  useHydratedStore(useShowAltColonies);

  const [expandedKeys, setExpandedKeys] = useState<ReadonlySet<string>>(() => new Set());
  const linkedKey = linkedColonyId !== null ? `${characterId}:${linkedColonyId}` : null;
  const isExpanded = (key: string) => expandedKeys.has(key) || key === linkedKey;
  const setOpen = useCallback(
    (key: string, open: boolean) =>
      setExpandedKeys((current) => {
        const next = new Set(current);
        if (open) next.add(key);
        else next.delete(key);
        return next;
      }),
    []
  );
  const latest = useRef({ isExpanded, linkedKey, onClearLinkedColony });
  useEffect(() => {
    latest.current = { isExpanded, linkedKey, onClearLinkedColony };
  });
  const toggle = useCallback(
    (key: string) => {
      const {
        isExpanded: expandedNow,
        linkedKey: linked,
        onClearLinkedColony: clear,
      } = latest.current;
      const open = expandedNow(key);
      if (key === linked && open) clear();
      setOpen(key, !open);
    },
    [setOpen]
  );
  const expand = useCallback((key: string) => setOpen(key, true), [setOpen]);

  const highlightedPlanetId = useHighlightParam();
  const ownListRef = useRef<HTMLDivElement>(null);
  useScrollToRowKey(ownListRef, highlightedPlanetId, data);

  const focusedLink = useRef<string | null>(null);
  useEffect(() => {
    if (linkedColonyId === null || !data) return;
    const id = `pi-colony-${characterId}-${linkedColonyId}-trigger`;
    if (focusedLink.current === id) return;
    const trigger = document.getElementById(id);
    if (!trigger) return;
    focusedLink.current = id;
    trigger.scrollIntoView?.({ block: 'center' });
    trigger.focus({ preventScroll: true });
  }, [linkedColonyId, data, characterId]);

  const {
    planetsResult,
    details,
    schematicNames,
    roster,
    pi,
    activeCharacterName,
    planetNames,
    pinTypeNames,
    productNames,
    planAdvice,
    advice,
    nowMs,
    planets,
    ownRows,
    altGroups,
    includeAlts,
    todayRows,
    check,
  } = model;

  const switchTargets = useMemo(
    () =>
      new Map(
        altGroups.map((g) => [g.characterId, { name: g.characterName, characterId: g.characterId }])
      ),
    [altGroups]
  );
  const switchCharacter = useCallback(
    (id: number) => void setActiveCharacter(id),
    [setActiveCharacter]
  );

  const otherCharacterCount =
    altGroups.length + roster.skipped.length + roster.notLoaded.length + roster.noColonies.length;
  const hasOtherCharacters = otherCharacterCount > 0;
  const hasAnyColoniesSurface = ownRows.length > 0 || hasOtherCharacters;

  const [statusFilter, setStatusFilter] = useState<ReadonlySet<CheckStatus>>(() => new Set());
  const filtering = statusFilter.size > 0;
  const toggleStatus = (status: CheckStatus) =>
    setStatusFilter((current) => {
      const next = new Set(current);
      if (next.has(status)) next.delete(status);
      else next.add(status);
      return next;
    });
  const {
    chips: statusChips,
    ownRows: visibleOwnRows,
    altGroups: visibleAltGroups,
  } = statusFilterView(ownRows, showAltColonies ? altGroups : [], statusFilter);

  const characterNameOf = (id: number) =>
    id === characterId
      ? activeCharacterName
      : (altGroups.find((g) => g.characterId === id)?.characterName ??
        t('pi.characterLabel', { id }));
  const nameOf = (row: ColonyCheckRow) =>
    planetNames.get(row.planetId) ?? t('pi.planetLabel', { id: row.planetId });
  const hubPrices = planAdvice.pricesFailed ? null : (planAdvice.input?.books.prices ?? null);
  const haulLabel = t(`piColonies.haulWord.${cadence.haulDays}`);
  const wins = advice ? totalQuickWins(advice.quickWins) : null;

  if (loading && !data) return null;

  return (
    <>
      {!!error && (
        <EmptyState title={t('common.loadFailedTitle')} hint={t('common.loadFailedHint')} />
      )}

      {data?.planetsFetchFailed && <EsiDidntAnswer onRetry={onRetry} />}

      {!hasAnyColoniesSurface ? (
        !error &&
        !data?.planetsFetchFailed &&
        (data?.planetsNeedsReauth ? (
          <EmptyState title={t('piColonies.unknownTitle')} hint={t('piColonies.unknownHint')} />
        ) : planetsResult && !planetsResult.fromCache ? (
          <NoColonies planHref={PLAN_HREF} />
        ) : (
          <CachedEmptyState
            result={planetsResult}
            title={t('pi.emptyTitle')}
            hint={t('pi.emptyHint')}
            fetchedTitle={t('pi.emptyFetchedTitle')}
          />
        ))
      ) : (
        <>
          {planAdvice.pricesFailed && <PricesUnavailable />}
          {ownRows.length > 0 || includeAlts ? (
            <TodayPanel
              rows={todayRows}
              check={check}
              nowMs={nowMs}
              nameOf={nameOf}
              characterNameOf={characterNameOf}
              pricesFailed={planAdvice.pricesFailed}
              todayPerDay={advice?.totals.todayPerDay ?? null}
              fixCount={advice?.quickWins.length ?? 0}
              fixGainPerDay={wins?.gainPerDay ?? 0}
              ownCount={ownRows.length}
              includesOthers={includeAlts}
              fetchedAt={planetsResult ? new Date(planetsResult.fetchedAt) : null}
              cadence={cadence}
              onHaulDaysChange={(days: PiCadenceDays) =>
                void setCadence({ ...cadence, haulDays: days })
              }
              planHref={PLAN_HREF}
            />
          ) : null}

          <AssumedCustomsNote
            names={assumedCustomsNames(advice?.colonies ?? [], (id) => t('pi.planetLabel', { id }))}
          />

          <Panel
            title={t('pi.colonies.panelTitle', {
              count: ownRows.length + (showAltColonies ? roster.colonies.length : 0),
            })}
            meta={
              <span className="text-[0.6875rem] font-normal text-text-dim normal-case max-md:hidden">
                {t('piColonies.attentionFirst')}
              </span>
            }
            padded={false}
          >
            {(hasOtherCharacters || statusChips.length > 0) && (
              <div
                role="group"
                aria-label={t('piColonies.statusFilter.label')}
                className="flex flex-wrap gap-2 border-b border-line px-3 py-2"
              >
                {hasOtherCharacters && (
                  <FilterChip
                    label={t('pi.altColonies.toggleLabel', { count: otherCharacterCount })}
                    selected={showAltColonies}
                    onToggle={() => void setShowAltColonies(!showAltColonies)}
                  />
                )}
                {statusChips.map(({ status, count }) => (
                  <FilterChip
                    key={status}
                    label={t(`piColonies.status.${status}`)}
                    count={count}
                    countLabel={t('piColonies.statusFilter.count', { count })}
                    selected={statusFilter.has(status)}
                    onToggle={() => toggleStatus(status)}
                  />
                ))}
              </div>
            )}
            {visibleOwnRows.length > 0 && <ColonyListHeader haulHours={haulHours} />}
            {ownRows.length === 0 ? (
              !filtering && (
                <EmptyState
                  title={t('pi.noOwnColoniesTitle')}
                  hint={showAltColonies ? undefined : t('pi.noOwnColoniesHint')}
                  className="py-6"
                />
              )
            ) : (
              <div ref={ownListRef}>
                {showAltColonies && visibleOwnRows.length > 0 && (
                  <CharacterGroupHeader name={activeCharacterName} />
                )}
                {visibleOwnRows.map((row, index) => {
                  const planet = planets.find((p) => p.planet_id === row.planetId)!;
                  return (
                    <ColonyRowView
                      key={row.key}
                      row={row}
                      planet={planet}
                      detail={details.get(row.planetId)?.cached?.data ?? null}
                      pi={pi}
                      nowMs={nowMs}
                      planetName={nameOf(row)}
                      pinTypeNames={pinTypeNames}
                      productNames={productNames}
                      schematicNames={schematicNames}
                      expanded={isExpanded(row.key)}
                      onToggle={toggle}
                      onExpand={expand}
                      primary={index === 0}
                      own
                      haulLabel={haulLabel}
                      prices={hubPrices}
                      highlighted={row.planetId === highlightedPlanetId}
                    />
                  );
                })}
              </div>
            )}

            {visibleOwnRows.length === 0 && visibleAltGroups.length > 0 && (
              <ColonyListHeader haulHours={haulHours} />
            )}
            {visibleAltGroups.map((group) => {
              const summaryParts: string[] = [];
              if (group.summary.stoppedCount > 0) {
                summaryParts.push(
                  t('pi.altColonies.summaryStopped', { count: group.summary.stoppedCount })
                );
              }
              if (group.summary.nextExpiryMs !== null) {
                summaryParts.push(
                  t('pi.altColonies.summaryNext', {
                    duration: formatDuration(
                      Math.max(0, group.summary.nextExpiryMs - nowMs) / 1000
                    ),
                  })
                );
              }
              return (
                <div key={group.characterId}>
                  <CharacterGroupHeader
                    name={group.characterName}
                    summary={summaryParts.length > 0 ? summaryParts.join(' · ') : undefined}
                    makesPerDay={group.makesPerDay}
                    fetchedAt={group.fetchedAt}
                    onSwitch={() => void setActiveCharacter(group.characterId)}
                  />
                  {group.colonies.map(({ row, planet, detail }) => (
                    <ColonyRowView
                      key={row.key}
                      row={row}
                      planet={planet}
                      detail={detail}
                      pi={pi}
                      nowMs={nowMs}
                      planetName={nameOf(row)}
                      pinTypeNames={pinTypeNames}
                      productNames={productNames}
                      schematicNames={schematicNames}
                      expanded={isExpanded(row.key)}
                      onToggle={toggle}
                      onExpand={expand}
                      primary={false}
                      own={false}
                      switchTo={switchTargets.get(group.characterId)}
                      onSwitch={switchCharacter}
                      haulLabel={haulLabel}
                      prices={hubPrices}
                    />
                  ))}
                </div>
              );
            })}

            {filtering && visibleOwnRows.length === 0 && visibleAltGroups.length === 0 && (
              <EmptyState
                title={t('piColonies.statusFilter.noMatchTitle')}
                hint={t('piColonies.statusFilter.noMatchHint')}
                action={
                  <Button size="sm" onClick={() => setStatusFilter(new Set())}>
                    {t('common.resetFilters')}
                  </Button>
                }
                className="py-6"
              />
            )}

            {showAltColonies &&
              (roster.notLoaded.length > 0 ||
                roster.noColonies.length > 0 ||
                roster.skipped.length > 0) && (
                <ul className="space-y-1 border-t border-line px-3 py-2 text-[0.6875rem] text-text-dim">
                  {roster.notLoaded.map((character) => (
                    <li
                      key={character.characterId}
                      className="flex items-center justify-between gap-2"
                    >
                      <span>{t('pi.altColonies.notLoaded', { name: character.name })}</span>
                      <SwitchToButton
                        name={character.name}
                        onSwitch={() => void setActiveCharacter(character.characterId)}
                      />
                    </li>
                  ))}
                  {roster.noColonies.length > 0 && (
                    <li>
                      {t('pi.altColonies.noColonies', { names: characterNames(roster.noColonies) })}
                    </li>
                  )}
                  {roster.skipped.length > 0 && (
                    <li className="text-warning">
                      {t('pi.altColonies.skipped', { names: characterNames(roster.skipped) })}
                    </li>
                  )}
                </ul>
              )}
            <p className="flex items-center gap-1.5 border-t border-line px-3 py-1.5 text-[0.6875rem] text-text-dim">
              {t('piColonies.cantSee.lead')}
              <InfoTooltip
                label={t('pi.stalenessLabel')}
                content={`${t('piColonies.cantSee.body')}\n${t('pi.stalenessTooltip')}`}
              />
            </p>
          </Panel>
        </>
      )}
    </>
  );
}
