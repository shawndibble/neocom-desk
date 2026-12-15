import { useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { InlineError } from '@/components/ui/InlineError';
import { LiveNote } from '@/components/ui/LiveStatus';
import { Trans, useTranslation } from 'react-i18next';
import {
  Button,
  Checkbox,
  EmptyState,
  InfoTooltip,
  IskAmount,
  SegmentedControl,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
} from '@/components/ui';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { inlineLinkClassName, tappableRowClassName } from '@/components/ui/controlStyles';
import { fittingItemCounts } from '@/engine/fittings/fittingExport';
import type { FitSellPrice } from '@/engine/fittings/fitSellPrice';
import type { FitSkillVerdict, MissingSkill } from '@/engine/fittings/fitSkillVerdict';
import type { LoadedFitting } from '@/engine/fittings/load';
import { popularFitLoad, type KillmailRef, type PopularFit } from '@/engine/fittings/popularFits';
import { fittingRequirementTypeIds } from '@/engine/fittings/skillGaps';
import { formatAge } from '@/lib/age';
import { cx } from '@/lib/cx';
import { formatCountdown } from '@/lib/duration';
import { useTouchContext } from '@/lib/useMediaQuery';
import { useNow } from '@/lib/useNow';
import { zkillFailureKey } from '@/lib/zkillFailureKey';
import { typeName } from '@/sde/loadSde';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { MissingSkillsList } from './MissingSkillsList';
import { useMissingSkillRows } from './useMissingSkillRows';
import {
  closestFit,
  listFits,
  sourceCounts,
  type FitSort,
  type FitSourceFilter,
  type ListedFit,
} from './popularFitList';
import { usePopularFits } from './popularFits';
import { PopularFitRow } from './PopularFitRow';
import { FitVerdictControl } from './PopularFitVerdict';
import { useFitTrainingSeconds } from './useFitTrainingSeconds';
import {
  fitVerdictSources,
  usePopularFitVerdicts,
  type FitVerdictSources,
  type VerdictFit,
} from './usePopularFitVerdicts';
import { useModuleNames } from './useModuleNames';
import { PopularFitKillmailModal } from './PopularFitKillmailModal';
import { useFitSellPrices } from './useFitSellPrices';
import { VirtualFitList } from './VirtualFitList';
import {
  useWorkbenchHullRows,
  workbenchHullSources,
  type WorkbenchHullSources,
  type WorkbenchRow,
} from './workbenchHullRows';
import { OutOfDateNote } from './WorkbenchOutOfDate';
import { WorkbenchSightingBadge } from './WorkbenchSightingBadge';

export interface PopularFitsSources extends WorkbenchHullSources, FitVerdictSources {
  typeName: (typeId: number) => Promise<string>;
}

const POPULAR_FITS_SOURCES: PopularFitsSources = {
  ...workbenchHullSources,
  ...fitVerdictSources,
  typeName: (typeId) => typeName(typeId),
};

interface PopularFitsPanelProps {
  shipTypeId: number;
  hullName: string;
  onOpen: (loaded: LoadedFitting) => void;
  busy?: boolean;
  capped?: boolean;
  sources?: PopularFitsSources;
}

type PanelRow = ListedFit &
  (
    | { source: 'loss'; fit: PopularFit; rank: number; price: FitSellPrice | undefined }
    | { source: 'guide'; guide: WorkbenchRow }
  );

const SORTS: readonly FitSort[] = ['newest', 'seen', 'training', 'cheapest'];

const ROW_ESTIMATE = 104;

const rowKey = (row: PanelRow) => row.key;

const completeSell = (price: FitSellPrice | undefined) =>
  price && !price.partial ? price.sell : null;

const unusableOf = (verdict: FitSkillVerdict | undefined) =>
  verdict?.kind === 'missing' ? verdict.unusableTypeIds : undefined;

export function PopularFitsPanel({
  shipTypeId,
  hullName,
  onOpen,
  busy = false,
  capped = true,
  sources = POPULAR_FITS_SOURCES,
}: PopularFitsPanelProps) {
  const { t } = useTranslation();
  const now = useNow();
  const characterId = useActiveCharacter((state) => state.activeCharacterId);
  const losses = usePopularFits(shipTypeId, sources.popularFits);
  const guides = useWorkbenchHullRows(shipTypeId, sources);
  const [filter, setFilter] = useState<FitSourceFilter>('all');
  const [flyOnly, setFlyOnly] = useState(false);
  const [sort, setSort] = useState<FitSort>('newest');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [killmails, setKillmails] = useState<{ key: string; refs: readonly KillmailRef[] } | null>(
    null
  );

  const lossFits = losses?.ok ? losses.fits : null;
  const guideRows = guides.status === 'ready' ? guides.rows : null;
  const lossItems = useMemo(
    () =>
      lossFits === null
        ? null
        : new Map(
            lossFits.map((fit) => [fit.key, fittingItemCounts(popularFitLoad(fit, '').fitting)])
          ),
    [lossFits]
  );
  const { hub, percent, prices: lossPrices } = useFitSellPrices(lossItems, sources.hubPrices);
  const rows = useMemo(
    (): PanelRow[] => [
      ...(lossFits ?? []).map((fit, index): PanelRow => {
        const price = lossPrices.get(fit.key);
        return {
          key: `loss:${fit.key}`,
          source: 'loss',
          fit,
          rank: index + 1,
          price,
          newest: fit.lastSeen === null ? null : Date.parse(fit.lastSeen),
          seen: fit.count,
          isk: completeSell(price),
        };
      }),
      ...(guideRows ?? []).map((row): PanelRow => ({
        key: `guide:${row.fit.id}`,
        source: 'guide',
        guide: row,
        newest: row.fit.dateAdded,
        seen: row.sighting?.count ?? 0,
        isk: completeSell(row.price),
      })),
    ],
    [lossFits, lossPrices, guideRows]
  );

  const typeIds = useMemo(() => {
    if (lossFits === null && guides.moduleTypeIds === null) return null;
    return [
      ...(lossFits ?? []).flatMap((fit) => fit.parts.modules.map((m) => m.typeId)),
      ...(guides.moduleTypeIds ?? []),
    ];
  }, [lossFits, guides.moduleTypeIds]);
  const names = useModuleNames(typeIds, sources.typeName);
  const verdictFits = useMemo(
    () =>
      rows.length === 0
        ? null
        : rows.map((row): VerdictFit => ({
            key: row.key,
            typeIds:
              row.source === 'loss'
                ? fittingRequirementTypeIds({
                    shipTypeId: row.fit.parts.hullTypeId,
                    ...row.fit.parts,
                  })
                : row.guide.requirementTypeIds,
          })),
    [rows]
  );
  const verdicts = usePopularFitVerdicts(verdictFits, sources);
  const seconds = useFitTrainingSeconds(verdicts);

  const touch = useTouchContext();
  const flyFilter = flyOnly && verdicts !== null;
  const sorts = verdicts === null ? SORTS.filter((value) => value !== 'training') : SORTS;
  const shownSort: FitSort = sorts.includes(sort) ? sort : 'newest';
  const lookup = useMemo(
    () => ({
      canFly: (key: string) => {
        const kind = verdicts?.get(key)?.kind;
        return kind === undefined ? undefined : kind === 'canFly';
      },
      seconds: (key: string) => seconds.get(key),
    }),
    [verdicts, seconds]
  );
  const { counts, inScope, shown, flyable } = useMemo(() => {
    const inScope = listFits(rows, { source: filter, flyOnly: false, sort: shownSort }, lookup);
    const flyableRows = inScope.filter((row) => lookup.canFly(row.key) === true);
    return {
      counts: sourceCounts(rows),
      inScope,
      shown: flyFilter ? flyableRows : inScope,
      flyable: flyableRows.length,
    };
  }, [rows, filter, shownSort, flyFilter, lookup]);
  const closest = flyFilter && shown.length === 0 ? closestFit(inScope, lookup.seconds) : undefined;

  const titleOf = (row: PanelRow) =>
    row.source === 'loss'
      ? t('fittings.popular.losses', { count: row.fit.count })
      : row.guide.fit.name || t('fittings.popular.workbench.unnamed');

  function renderRow(row: PanelRow) {
    const verdict = verdicts?.get(row.key);
    const open = expanded === row.key && verdict?.kind === 'missing';
    const shared: SharedRowProps = {
      source: row.source,
      title: titleOf(row),
      names,
      unusable: unusableOf(verdict),
      verdict: (
        <FitVerdictControl
          verdict={verdict}
          seconds={seconds.get(row.key)}
          expanded={open}
          onToggle={() => setExpanded(open ? null : row.key)}
        />
      ),
      details:
        open && characterId !== null ? (
          <InlineMissingSkills
            entries={verdict.skills}
            characterId={characterId}
            fittingName={titleOf(row)}
          />
        ) : undefined,
    };
    return row.source === 'loss' ? (
      <LossFitRow
        shared={shared}
        fit={row.fit}
        price={row.price}
        hub={hub.systemName}
        now={now}
        disabled={busy}
        onKillmail={() => setKillmails({ key: row.fit.key, refs: row.fit.killmails })}
        onOpen={() =>
          onOpen(
            popularFitLoad(row.fit, t('fittings.popular.fitName', { hullName, rank: row.rank }))
          )
        }
      />
    ) : (
      <GuideFitRow
        shared={shared}
        guide={row.guide}
        now={now}
        hub={hub.systemName}
        disabled={busy || guides.loading}
        onOpen={() => void guides.load(row.guide.fit, onOpen)}
      />
    );
  }

  const lossStatus: ReactNode =
    losses === null ? (
      <Spinner size="sm" showLabel delayMs={200} label={t('fittings.popular.loading')} />
    ) : !losses.ok ? (
      <LiveNote className="text-xs text-warning">
        {t(zkillFailureKey(losses.reason, 'fittings.popular.failed'))}
      </LiveNote>
    ) : losses.fits.length === 0 && (filter === 'loss' || rows.length === 0) ? (
      <EmptyState variant="inline" title={t('fittings.popular.empty')} />
    ) : null;
  const guideStatus: ReactNode =
    guides.status === 'loading' ? (
      <Spinner size="sm" showLabel delayMs={200} label={t('fittings.popular.workbench.loading')} />
    ) : guides.status === 'failed' ? (
      <LiveNote className="text-xs text-warning">{t('fittings.popular.workbench.failed')}</LiveNote>
    ) : guides.status === 'empty' && (filter === 'guide' || rows.length === 0) ? (
      <p className="text-xs text-text-dim">{t('fittings.popular.workbench.empty')}</p>
    ) : null;

  const killmailPrice = killmails === null ? undefined : lossPrices.get(killmails.key);

  return (
    <section aria-label={t('fittings.popular.title')} className="space-y-2">
      <div className="flex items-center gap-1.5">
        <h3 className={eyebrowClassName}>{t('fittings.popular.heading')}</h3>
        <InfoTooltip
          glyph="info"
          label={t('fittings.popular.sourcesLabel')}
          content={t('fittings.popular.sources', { hub: hub.systemName })}
        />
      </div>
      <p className="text-xs text-text-dim">{t('fittings.popular.caption', { context: touch })}</p>
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl<FitSourceFilter>
          size="sm"
          label={t('fittings.popular.sourceLabel')}
          options={(['all', 'loss', 'guide'] as const).map((value) => ({
            value,
            label: t(`fittings.popular.filter.${value}`, { n: counts[value] }),
          }))}
          value={filter}
          onChange={setFilter}
        />
        {verdicts !== null && (
          <label
            className={cx(
              tappableRowClassName,
              'flex cursor-pointer items-center gap-2 text-xs text-text'
            )}
          >
            <Checkbox checked={flyOnly} onChange={() => setFlyOnly(!flyOnly)} />
            {t('fittings.popular.canFlyNow')}
            <span className="text-text-dim tabular-nums">
              {t('fittings.popular.canFlyCount', { flyable, total: inScope.length })}
            </span>
          </label>
        )}
        <div className="ml-auto flex items-center gap-1.5 text-xs text-text-dim">
          <span aria-hidden="true">{t('fittings.popular.sortLabel')}</span>
          <Select value={shownSort} onValueChange={(value) => setSort(value as FitSort)}>
            <SelectTrigger aria-label={t('fittings.popular.sortLabel')} size="sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {sorts.map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`fittings.popular.sort.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {filter !== 'guide' && lossStatus}
      {filter !== 'loss' && guideStatus}
      {flyFilter && shown.length === 0 && inScope.length > 0 && (
        <div className="space-y-2 border border-dashed border-line-bright p-3 text-sm">
          <p>{t('fittings.popular.noneFlyable', { count: inScope.length })}</p>
          {closest && (
            <p className="text-xs text-text-dim">
              {t('fittings.popular.closest', {
                name:
                  closest.source === 'loss'
                    ? t('fittings.popular.closestLoss', { count: closest.fit.count })
                    : titleOf(closest),
                time: formatCountdown(seconds.get(closest.key) ?? 0),
              })}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setFlyOnly(false)}>
              {t('fittings.popular.showAll')}
            </Button>
            {closest && (
              <Button
                size="sm"
                onClick={() => {
                  setFlyOnly(false);
                  setSort('training');
                  setExpanded(closest.key);
                }}
              >
                {t('fittings.popular.showClosest')}
              </Button>
            )}
          </div>
        </div>
      )}
      {shown.length > 0 && (
        <VirtualFitList
          items={shown}
          itemKey={rowKey}
          estimateSize={ROW_ESTIMATE}
          label={t('fittings.popular.listLabel')}
          capped={capped}
          renderItem={renderRow}
        />
      )}
      {filter !== 'loss' && guides.status === 'ready' && <OutOfDateNote list={guides} />}
      {killmails !== null && (
        <PopularFitKillmailModal
          killmails={killmails.refs}
          fitPrice={killmailPrice && <FitPrice price={killmailPrice} />}
          pricing={{ hub, percent }}
          onClose={() => setKillmails(null)}
          onOpenFit={(fitting) => {
            if (busy) return;
            setKillmails(null);
            onOpen({ kind: 'fitting', source: 'text', fitting, unresolved: [] });
          }}
        />
      )}
    </section>
  );
}

type SharedRowProps = Pick<
  ComponentProps<typeof PopularFitRow>,
  'source' | 'title' | 'names' | 'unusable' | 'verdict' | 'details'
>;

interface SourceRowProps {
  shared: SharedRowProps;
  now: number;
  disabled: boolean;
  onOpen: () => void;
}

function LossFitRow({
  shared,
  fit,
  price,
  now,
  hub,
  disabled,
  onOpen,
  onKillmail,
}: SourceRowProps & {
  fit: PopularFit;
  price: FitSellPrice | undefined;
  hub: string;
  onKillmail: () => void;
}) {
  const { t } = useTranslation();
  return (
    <PopularFitRow
      {...shared}
      meta={
        fit.lastSeen === null
          ? undefined
          : ` · ${t('fittings.popular.lastSeen', {
              age: formatAge(Math.max(0, now - Date.parse(fit.lastSeen)), t),
            })}`
      }
      action={
        <button
          type="button"
          onClick={onKillmail}
          className={cx(
            inlineLinkClassName,
            tappableRowClassName,
            'inline-flex shrink-0 items-center'
          )}
        >
          {t('fittings.popular.killmail.title')}
        </button>
      }
      price={price === undefined ? undefined : <FitPrice price={price} />}
      modules={fit.parts.modules}
      disabled={disabled}
      onOpen={onOpen}
    >
      <UnpricedNote price={price} hub={hub} />
    </PopularFitRow>
  );
}

function GuideFitRow({
  shared,
  guide,
  now,
  hub,
  disabled,
  onOpen,
}: SourceRowProps & { guide: WorkbenchRow; hub: string }) {
  const { t } = useTranslation();
  const { fit, modules, price, sighting, loadFailed } = guide;
  return (
    <PopularFitRow
      {...shared}
      meta={` · ${t('fittings.popular.workbench.created', {
        age: formatAge(Math.max(0, now - fit.dateAdded), t),
      })}`}
      price={price === undefined ? undefined : <FitPrice price={price} />}
      modules={modules}
      disabled={disabled}
      onOpen={onOpen}
    >
      <UnpricedNote price={price} hub={hub} />
      <WorkbenchSightingBadge sighting={sighting} />
      {loadFailed && <InlineError>{t('fittings.popular.workbench.loadFailed')}</InlineError>}
    </PopularFitRow>
  );
}

function InlineMissingSkills({
  entries,
  characterId,
  fittingName,
}: {
  entries: readonly MissingSkill[];
  characterId: number;
  fittingName: string;
}) {
  const missing = useMissingSkillRows(entries, characterId);
  if (!missing) return <Spinner size="sm" showLabel delayMs={200} />;
  return (
    <MissingSkillsList
      entries={entries}
      characterId={characterId}
      fittingName={fittingName}
      missing={missing}
    />
  );
}

function UnpricedNote({ price, hub }: { price: FitSellPrice | undefined; hub: string }) {
  const { t } = useTranslation();
  if (!price?.partial) return null;
  return (
    <p className="text-xs text-text-dim">
      {t('fittings.popular.unpriced', { count: price.unpricedTypes, hub })}
    </p>
  );
}

function FitPrice({ price }: { price: FitSellPrice }) {
  return (
    <Trans
      i18nKey={price.partial ? 'fittings.popular.pricePartial' : 'fittings.popular.price'}
      components={{ isk: <IskAmount value={price.sell} /> }}
    />
  );
}
