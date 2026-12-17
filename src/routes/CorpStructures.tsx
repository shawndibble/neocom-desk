import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GrantBanner } from '@/app/GrantNote';
import { CORP_SCOPES_FOR_CAPABILITY } from '@/features/corp/corpScopes';
import { useCorpAccess } from '@/features/corp/useCorpAccess';
import { useActiveCharacter } from '@/stores/activeCharacter';
import {
  Button,
  CachedNotice,
  ColumnPickerMenu,
  DataAgeBadge,
  DataTable,
  EmptyState,
  FilterBar,
  FilterChip,
  FilterField,
  IconButton,
  LiveStatus,
  PageHeader,
  Panel,
  SearchInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  TextInput,
  Tooltip,
  textActionClassName,
  type ActiveFilter,
  type DataTableColumn,
} from '@/components/ui';
import { SEVERITY_TEXT } from '@/components/ui/severityTone';
import * as Icon from '@/components/ui/icons';
import { LiveNote } from '@/components/ui/LiveStatus';
import { Collapse } from '@/components/ui/Collapse';
import { SecurityStatus } from '@/components/SecurityStatus';
import { DataGate } from '@/components/DataGate';
import type { BoardExtractionSource } from '@/engine/corp/board';
import {
  FUEL_BLOCK_VOLUME_M3,
  fuelPlan,
  fuelUntilMs,
  starbaseFuelPlan,
  type FuelPlan,
} from '@/engine/corp/fuelPlan';
import { gasPlan, MAGMATIC_GAS_VOLUME_M3, METENOX_TYPE_ID } from '@/engine/corp/metenox';
import { shiftUtcDate, utcDay } from '@/engine/localDay';
import { structureStateLabel } from '@/features/corp/boardSources';
import { corpLabelText, type CorpLabel } from '@/features/corp/corpTicker';
import type { ServiceFact } from '@/engine/corp/structureServices';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadServiceFacts } from '@/features/corp/structures/serviceFacts';
import { StructureDetail } from '@/features/corp/structures/StructureDetail';
import { eveReadAtMs } from '@/features/corp/corpRead';
import { fuelHangarSummary } from '@/features/corp/structures/fuelHangar';
import { useCorpStockTargetsStore } from '@/features/corp/stockTargets';
import { multibuyText } from '@/engine/market/haulingPlan';
import { loadStructureFuelBays, type CorpFuelBays } from '@/features/corp/structures/fuelBays';
import { useFuelRates, withMeasuredRates } from '@/features/corp/structures/fuelRatePref';
import { useFuelUntil } from '@/features/corp/structures/fuelUntilPref';
import {
  byUrgency,
  filterStructureRows,
  shortStructureName,
  structureRows,
  structureWhen,
  type StructureFilter,
  type StructureRow,
} from '@/features/corp/structures/structureRows';
import { loadTypeNames } from '@/features/character/typeNames';
import {
  toBoardStarbases,
  toStructureSources,
} from '@/features/overview/widgets/data/corpStarbaseModels';
import {
  loadCorpStarbasesAllFeed,
  type CorpStarbasesFeed,
} from '@/features/overview/widgets/data/corpFeeds';
import {
  loadAllMoonChunksBoard,
  loadAllStructuresBoard,
  type StructuresBoardData,
} from '@/features/overview/data/boardData';
import { structuresView } from '@/features/overview/data/corpCards';
import { useSolarSystemIndex } from '@/features/route/useSolarSystems';
import { writeToClipboard } from '@/lib/clipboard';
import { formatEveDateTime } from '@/lib/eveTime';
import { formatCount } from '@/lib/formatCount';
import { createNumberFormat } from '@/lib/numberLocale';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { useNow } from '@/lib/useNow';
import { useRouteSnapshot } from '@/lib/useRouteSnapshot';
import { useUrlParam, useUrlParams } from '@/lib/useUrlState';
import { boolParam, optionalIdParam, optionalSortParam, textParam } from '@/lib/urlState';
import { TableScroll } from '@/components/ui/TableScroll';
import { TableActionsMenu } from '@/components/ui/TableExport';
import { useTableExport } from '@/components/ui/useTableExport';
import { useColumnVisibility } from '@/lib/columnVisibility';
import {
  STRUCTURE_COLUMN_IDS,
  useVisibleStructureColumns,
  type StructureColumnId,
} from '@/features/corp/structures/structureColumns';
import type { CsvColumn } from '@/lib/csv';

const FILTER_PARAMS = {
  q: textParam(),
  corp: optionalIdParam(),
  problems: boolParam(),
};
const SORT_PARAM = optionalSortParam();
const OPEN_PARAM = optionalIdParam();

const ANY = '__any';
const DASH = '—';
const NO_CORPORATIONS: ReadonlyMap<number, CorpLabel> = new Map();
const formatTenths = createNumberFormat({ maximumFractionDigits: 1 });
const DEFAULT_FUEL_DAYS = 30;

interface GasFacts {
  onHand: number | null;
  needed: number | null;
}

interface FuelRow {
  blocks: number | null;
  plan: FuelPlan;
  gas: GasFacts | null;
}

interface StructuresSnapshot {
  data: StructuresBoardData;
  extractions: ReadonlyMap<number, BoardExtractionSource>;
  typeNames: ReadonlyMap<number, string>;
  fuelBays: ReadonlyMap<number, CorpFuelBays>;
  towers: CorpStarbasesFeed | null;
}

async function loadStructuresSnapshot(): Promise<StructuresSnapshot> {
  const [data, moons, fuelBays, towerFeed] = await Promise.all([
    loadAllStructuresBoard(),
    loadAllMoonChunksBoard().catch(() => null),
    loadStructureFuelBays().catch(() => new Map<number, CorpFuelBays>()),
    loadCorpStarbasesAllFeed().catch(() => null),
  ]);
  const typeIds = (data.structures ?? [])
    .map((structure) => structure.typeId)
    .filter((id): id is number => id !== undefined);
  const typeNames = typeIds.length === 0 ? new Map<number, string>() : await loadTypeNames(typeIds);
  return {
    data,
    extractions: new Map(
      (moons?.extractions ?? []).map((extraction) => [extraction.structureId, extraction])
    ),
    typeNames: new Map([...typeNames, ...(towerFeed?.typeNames ?? [])]),
    fuelBays,
    towers: towerFeed?.readable ? towerFeed : null,
  };
}

const NO_FACTS: ReadonlyMap<number, readonly ServiceFact[]> = new Map();

function isoOrNull(ms: number | null | undefined): string | null {
  return ms == null ? null : new Date(ms).toISOString();
}

function namePrefix(name: string): string {
  const cut = name.indexOf(' - ');
  return cut > 0 ? name.slice(0, cut) : DASH;
}

export function CorpStructures() {
  const { t } = useTranslation();
  const now = useNow();
  const systems = useSolarSystemIndex();
  const snapshot = useRouteSnapshot<StructuresSnapshot>(loadStructuresSnapshot, undefined, {
    staleWhileRevalidate: true,
    cacheKey: 'corp-structures',
  });
  const data = snapshot.data?.data ?? null;
  const [params, setParams] = useUrlParams(FILTER_PARAMS);
  const [sort, setSort] = useUrlParam('sort', SORT_PARAM);
  const [openId, setOpenId] = useUrlParam('structure', OPEN_PARAM);
  const [search] = useDebouncedValue(params.q);
  const storedFuelUntil = useFuelUntil((s) => s.value);
  const setFuelUntil = useFuelUntil((s) => s.setValue);
  const fuelRates = useFuelRates((s) => s.value);
  const setFuelRates = useFuelRates((s) => s.setValue);
  const fuelPrefsHydrated = useHydratedStore(useFuelUntil, useFuelRates);
  const today = utcDay(now);
  const fuelUntil =
    storedFuelUntil !== null && storedFuelUntil >= today
      ? storedFuelUntil
      : shiftUtcDate(today, DEFAULT_FUEL_DAYS);
  const { copied, flash } = useCopyFeedback<'copied' | 'failed'>(2000);

  const towers = snapshot.data?.towers ?? null;
  const activeCharacterId = useActiveCharacter((state) => state.activeCharacterId);
  const { missingScopes } = useCorpAccess();
  const towersNeedGrant = CORP_SCOPES_FOR_CAPABILITY.canReadStarbases.some((scope) =>
    missingScopes.includes(scope)
  );
  const structureSources = data?.structures;
  const loadFacts = useCallback(
    () => loadServiceFacts(structureSources ?? [], Date.now()).catch(() => NO_FACTS),
    [structureSources]
  );
  const serviceFacts = useKeyedLoad(
    structureSources ? structureSources.map((structure) => structure.structureId).join(',') : null,
    loadFacts
  );
  const view = useMemo(
    () =>
      data ? structuresView(data, now, towers ? toBoardStarbases(towers, now) : undefined) : null,
    [data, towers, now]
  );
  const rows = useMemo(
    () =>
      view?.items
        ? structureRows(
            [...(data?.structures ?? []), ...(towers ? toStructureSources(towers, now) : [])],
            view.items,
            serviceFacts.data
          ).sort(byUrgency)
        : [],
    [view, data, towers, now, serviceFacts.data]
  );
  const corporations = useMemo(
    () =>
      towers?.corporations
        ? new Map([...towers.corporations, ...(data?.corporations ?? [])])
        : (data?.corporations ?? NO_CORPORATIONS),
    [towers, data]
  );
  const fuelRows = useMemo(() => {
    const byId = new Map<number, FuelRow>();
    const untilMs = fuelUntilMs(fuelUntil);
    for (const { source } of rows) {
      if (source.tower) {
        byId.set(source.structureId, {
          blocks: source.tower.blocks,
          plan: starbaseFuelPlan({
            perDay: source.tower.perDay,
            fuelExpiresMs: source.fuelExpiresMs,
            untilMs,
          }),
          gas: null,
        });
        continue;
      }
      const corp =
        source.corporationId === undefined
          ? undefined
          : snapshot.data?.fuelBays.get(source.corporationId);
      const blocks = corp ? (corp.bays.get(source.structureId) ?? 0) : null;
      const gasOnHand =
        source.typeId === METENOX_TYPE_ID && corp ? (corp.gas.get(source.structureId) ?? 0) : null;
      byId.set(source.structureId, {
        gas:
          source.typeId === METENOX_TYPE_ID
            ? {
                onHand: gasOnHand,
                needed: gasPlan({ gas: gasOnHand, readAtMs: corp?.readAtMs ?? null, untilMs })
                  .needed,
              }
            : null,
        blocks,
        plan: fuelPlan({
          blocks,
          bayReadAtMs: corp?.readAtMs ?? null,
          fuelExpiresMs: source.fuelExpiresMs,
          expiryReadAtMs:
            source.corporationId === undefined
              ? null
              : eveReadAtMs(data?.expiresAtByCorp?.get(source.corporationId)),
          untilMs,
          knownPerDay: fuelRates[source.structureId] ?? null,
        }),
      });
    }
    return byId;
  }, [rows, data, snapshot.data, fuelUntil, fuelRates]);
  useEffect(() => {
    if (!fuelPrefsHydrated) return;
    const measured = new Map<number, number>();
    for (const [structureId, { plan }] of fuelRows) {
      if (plan.rateSource === 'measured' && plan.perDay !== null)
        measured.set(structureId, plan.perDay);
    }
    const next = withMeasuredRates(fuelRates, measured);
    if (next !== fuelRates) void setFuelRates(next);
  }, [fuelRows, fuelRates, fuelPrefsHydrated, setFuelRates]);
  const fuelOf = useCallback(
    (row: StructureRow) => fuelRows.get(row.source.structureId),
    [fuelRows]
  );
  const multiCorp = corporations.size > 1;
  const corpOf = useCallback(
    (row: StructureRow) =>
      row.source.corporationId === undefined
        ? undefined
        : corporations.get(row.source.corporationId),
    [corporations]
  );
  const systemOf = useCallback(
    (row: StructureRow) =>
      row.source.systemId === undefined ? undefined : systems?.get(row.source.systemId),
    [systems]
  );
  const systemName = useCallback(
    (row: StructureRow) => systemOf(row)?.name ?? namePrefix(row.source.name),
    [systemOf]
  );

  const filter = useMemo<StructureFilter>(
    () => ({ corp: params.corp, problems: params.problems, q: search }),
    [params.corp, params.problems, search]
  );
  const visible = useMemo(
    () =>
      filterStructureRows(rows, filter, {
        corporation: (id) => {
          const corp = id === undefined ? undefined : corporations.get(id);
          return corp ? `${corp.name} ${corp.ticker}` : '';
        },
        system: (id) => (id === undefined ? '' : (systems?.get(id)?.name ?? '')),
      }),
    [rows, filter, corporations, systems]
  );
  const problemCount = rows.filter((row) => row.problem).length;
  const corpOptions = useMemo(
    () => [...corporations].sort(([, a], [, b]) => a.name.localeCompare(b.name)),
    [corporations]
  );

  const columns = useMemo<DataTableColumn<StructureRow>[]>(() => {
    const C = 'corp.structures.col';
    return [
      ...(multiCorp
        ? [
            {
              id: 'corp',
              header: t(`${C}.corp`),
              phoneHidden: true,
              render: (row: StructureRow) => {
                const corp = corpOf(row);
                return corp ? (
                  <Tooltip content={corp.name}>
                    <span>{corp.ticker}</span>
                  </Tooltip>
                ) : (
                  DASH
                );
              },
              sortValue: (row: StructureRow) => corpOf(row)?.ticker,
            },
          ]
        : []),
      {
        id: 'structure',
        header: t(`${C}.structure`),
        primary: true,
        render: (row) => (
          <span className="font-medium text-accent">{shortStructureName(row.source.name)}</span>
        ),
        sortValue: (row) => shortStructureName(row.source.name),
      },
      {
        id: 'type',
        header: t(`${C}.type`),
        phoneHidden: true,
        render: (row) => (
          <span data-dense-omit>
            {(row.source.typeId !== undefined && snapshot.data?.typeNames.get(row.source.typeId)) ||
              DASH}
          </span>
        ),
        sortValue: (row) =>
          row.source.typeId === undefined
            ? undefined
            : snapshot.data?.typeNames.get(row.source.typeId),
      },
      {
        id: 'system',
        header: t(`${C}.system`),
        render: (row) => {
          const system = systemOf(row);
          return (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              {systemName(row)}
              {system && <SecurityStatus security={system.security} />}
            </span>
          );
        },
        sortValue: systemName,
      },
      {
        id: 'fuel',
        header: t(`${C}.fuel`),
        align: 'right',
        cardCorner: true,
        render: (row) =>
          row.fuel ? (
            <span className="flex flex-col items-end">
              <span className={`whitespace-nowrap ${SEVERITY_TEXT[row.fuel.severity]}`}>
                {structureWhen(row.fuel, t)}
              </span>
              {row.fuel.deadlineMs !== null && (
                <span className="text-xs text-text-dim max-sm:hidden">
                  {formatEveDateTime(new Date(row.fuel.deadlineMs))}
                </span>
              )}
            </span>
          ) : (
            DASH
          ),
        sortValue: (row) => (row.fuel ? row.remaining : undefined),
      },
      {
        id: 'blocks',
        header: t(`${C}.blocks`),
        align: 'right',
        stackAffix: { after: t('corp.structures.stackAffix.blocks') },
        headerTooltip: t('corp.structures.fuelPlan.blocksHint'),
        render: (row) => {
          const fuel = fuelOf(row);
          if (!fuel || fuel.blocks === null)
            return (
              <span data-dense-omit className="text-xs text-text-dim">
                {t('corp.structures.fuelPlan.noBayAccess')}
              </span>
            );
          return (
            <span className="sm:flex sm:flex-col sm:items-end">
              <span className="tabular-nums">{formatCount(fuel.blocks)}</span>
              {fuel.gas?.onHand != null && (
                <span className="tabular-nums text-text-dim">
                  {t('corp.structures.fuelPlan.gasOnHand', { gas: formatCount(fuel.gas.onHand) })}
                </span>
              )}
              {fuel.plan.ratePending && (
                <span className="text-xs text-text-dim max-sm:hidden">
                  {t('corp.structures.fuelPlan.ratePending')}
                </span>
              )}
              {fuel.plan.perDay !== null && (
                <span className="text-xs text-text-dim max-sm:hidden">
                  {t(
                    fuel.plan.rateSource === 'remembered'
                      ? 'corp.structures.fuelPlan.perDayRemembered'
                      : 'corp.structures.fuelPlan.perDay',
                    {
                      rate:
                        fuel.plan.perDay < 1
                          ? formatTenths(fuel.plan.perDay)
                          : formatCount(fuel.plan.perDay),
                    }
                  )}
                </span>
              )}
            </span>
          );
        },
        sortValue: (row) => fuelOf(row)?.blocks ?? undefined,
      },
      {
        id: 'needed',
        header: t(`${C}.needed`),
        align: 'right',
        stackAffix: { after: t('corp.structures.stackAffix.needed') },
        headerTooltip: t('corp.structures.fuelPlan.neededHint'),
        render: (row) => {
          const fuel = fuelOf(row);
          const needed = fuel?.plan.needed ?? null;
          const gasNeeded = fuel?.gas?.needed ?? null;
          if (needed === null && gasNeeded === null) return <span data-dense-omit>{DASH}</span>;
          return (
            <span className="sm:flex sm:flex-col sm:items-end">
              <span className="tabular-nums">{needed === null ? DASH : formatCount(needed)}</span>
              {gasNeeded !== null && (
                <span className="tabular-nums text-text-dim">
                  {t('corp.structures.fuelPlan.gasNeeded', { gas: formatCount(gasNeeded) })}
                </span>
              )}
            </span>
          );
        },
        sortValue: (row) => fuelOf(row)?.plan.needed ?? undefined,
      },
      {
        id: 'state',
        header: t(`${C}.state`),
        phoneHidden: true,
        render: (row) => (
          <span data-dense-omit>
            {row.source.state ? structureStateLabel(row.source.state) : DASH}
          </span>
        ),
        sortValue: (row) => row.source.state ?? undefined,
      },
      {
        id: 'timer',
        header: t(`${C}.timer`),
        align: 'right',
        stackAffix: { before: t('corp.structures.stackAffix.timer') },
        render: (row) =>
          row.timer ? (
            <span className={SEVERITY_TEXT[row.timer.severity]}>{structureWhen(row.timer, t)}</span>
          ) : (
            <span data-dense-omit>{DASH}</span>
          ),
        sortValue: (row) => row.timer?.deadlineMs ?? undefined,
      },
      {
        id: 'services',
        header: t(`${C}.services`),
        phoneHidden: true,
        render: (row) => {
          const online = row.source.services.filter((service) => service.state === 'online');
          if (row.source.services.length === 0)
            return <span data-dense-omit>{t('corp.structures.servicesNone')}</span>;
          const services = (
            <span data-dense-omit className={row.offline.length > 0 ? 'max-sm:hidden' : undefined}>
              {t('corp.structures.servicesOnline', { count: online.length })}
              {row.offline.length > 0 && (
                <span className="text-danger">
                  {' · '}
                  {row.offline.map((item) => item.detail).join(', ')}
                </span>
              )}
              {row.unusedServices.length > 0 && (
                <span className="text-warning">
                  {' · '}
                  {t('corp.structures.servicesUnused', { count: row.unusedServices.length })}
                </span>
              )}
            </span>
          );
          return row.offline.length === 0 ? (
            services
          ) : (
            <>
              {services}
              <span className="text-danger sm:hidden">
                {t('corp.structures.offlineCount', { count: row.offline.length })}
              </span>
            </>
          );
        },
        sortValue: (row) => row.offline.length,
      },
      {
        id: 'unanchoring',
        header: t(`${C}.unanchoring`),
        align: 'right',
        phoneHidden: true,
        render: (row) => (
          <span data-dense-omit>{row.unanchor ? structureWhen(row.unanchor, t) : DASH}</span>
        ),
        sortValue: (row) => row.unanchor?.deadlineMs ?? undefined,
      },
    ];
  }, [t, multiCorp, corpOf, systemOf, systemName, snapshot.data, fuelOf]);

  const {
    visible: visibleColumnIds,
    isVisible,
    toggle,
    reset,
  } = useColumnVisibility(useVisibleStructureColumns, STRUCTURE_COLUMN_IDS);
  const shownColumns = useMemo(
    () =>
      columns.filter(
        (column) => column.id === 'structure' || isVisible(column.id as StructureColumnId)
      ),
    [columns, isVisible]
  );
  const pickerIds = useMemo(
    () => STRUCTURE_COLUMN_IDS.filter((id) => multiCorp || id !== 'corp'),
    [multiCorp]
  );
  const columnsById = useMemo(
    () =>
      Object.fromEntries(columns.map((column) => [column.id, column])) as Record<
        StructureColumnId,
        DataTableColumn<StructureRow>
      >,
    [columns]
  );
  const csvColumns = useMemo<CsvColumn<StructureRow>[]>(() => {
    const C = 'corp.structures.col';
    return [
      { header: t(`${C}.corp`), value: (row) => corpOf(row)?.name ?? null },
      { header: t(`${C}.structure`), value: (row) => shortStructureName(row.source.name) },
      {
        header: t(`${C}.type`),
        value: (row) =>
          row.source.typeId === undefined
            ? null
            : (snapshot.data?.typeNames.get(row.source.typeId) ?? null),
      },
      { header: t(`${C}.system`), value: (row) => systemOf(row)?.name ?? null },
      { header: t(`${C}.fuel`), value: (row) => isoOrNull(row.source.fuelExpiresMs) },
      { header: t(`${C}.blocks`), value: (row) => fuelOf(row)?.blocks ?? null },
      { header: t(`${C}.needed`), value: (row) => fuelOf(row)?.plan.needed ?? null },
      {
        header: t(`${C}.state`),
        value: (row) => (row.source.state ? structureStateLabel(row.source.state) : null),
      },
      { header: t(`${C}.timer`), value: (row) => isoOrNull(row.timer?.deadlineMs) },
      {
        header: t(`${C}.services`),
        value: (row) =>
          row.source.services.length === 0
            ? null
            : row.source.services
                .filter((service) => service.state === 'online')
                .map((service) => service.name)
                .join(', '),
      },
      {
        header: t('corp.structures.csvOffline'),
        value: (row) =>
          row.source.services.length === 0
            ? null
            : row.source.services
                .filter((service) => service.state !== 'online')
                .map((service) => service.name)
                .join(', '),
      },
      { header: t(`${C}.unanchoring`), value: (row) => isoOrNull(row.unanchor?.deadlineMs) },
    ];
  }, [t, corpOf, systemOf, fuelOf, snapshot.data]);
  const structuresExport = useTableExport({
    surface: 'corp-structures',
    rows,
    columns: csvColumns,
    source: 'rows',
  });

  const shoppingList = useMemo(
    () =>
      visible.flatMap((row) => {
        const needed = fuelOf(row)?.plan.needed ?? null;
        return needed !== null && needed > 0 ? [{ row, needed }] : [];
      }),
    [visible, fuelOf]
  );
  const gasList = visible.flatMap((row) => {
    const needed = fuelOf(row)?.gas?.needed ?? null;
    return needed !== null && needed > 0 ? [{ row, needed }] : [];
  });
  const totalGas = gasList.reduce((sum, item) => sum + item.needed, 0);
  const totalNeeded = shoppingList.reduce((sum, item) => sum + item.needed, 0);
  const unknownNeeded = visible.filter((row) => (fuelOf(row)?.plan.needed ?? null) === null).length;
  const noBayAccess = visible.some(
    (row) => !row.source.tower && (fuelOf(row)?.blocks ?? null) === null
  );

  const stockTargets = useCorpStockTargetsStore((s) => s.value);
  const hangarSummary = useMemo(
    () =>
      fuelHangarSummary({
        corporationIds: [
          ...new Set(
            visible.flatMap((row) =>
              row.source.corporationId === undefined ? [] : [row.source.corporationId]
            )
          ),
        ],
        hangars: snapshot.data?.fuelBays ?? new Map(),
        needed: totalNeeded,
        targets: stockTargets,
      }),
    [visible, snapshot.data, totalNeeded, stockTargets]
  );
  const hangarPlaces = hangarSummary
    ? [...hangarSummary.byLocation]
        .map(([id, qty]) => {
          const place = rows.find((row) => row.source.structureId === id);
          return {
            id,
            qty,
            name: place
              ? shortStructureName(place.source.name)
              : t('corp.structures.fuelPlan.otherPlace'),
          };
        })
        .sort((a, b) => b.qty - a.qty)
    : [];
  const [placesOpen, setPlacesOpen] = useState(false);
  const placesId = useId();

  async function copyToBuy() {
    if (!hangarSummary) return;
    try {
      await writeToClipboard(
        multibuyText([{ name: hangarSummary.buyBlockName, quantity: hangarSummary.toBuy }])
      );
      flash('copied');
    } catch {
      flash('failed');
    }
  }

  async function copyList() {
    const lines = shoppingList.map(({ row, needed }) =>
      t('corp.structures.fuelPlan.copyLine', {
        structure: shortStructureName(row.source.name),
        system: systemName(row),
        count: needed,
        blocks: formatCount(needed),
      })
    );
    lines.push(
      t('corp.structures.fuelPlan.copyTotal', {
        date: fuelUntil,
        count: totalNeeded,
        blocks: formatCount(totalNeeded),
        volume: formatCount(totalNeeded * FUEL_BLOCK_VOLUME_M3),
      })
    );
    if (gasList.length > 0) {
      lines.push(
        ...gasList.map(({ row, needed }) =>
          t('corp.structures.fuelPlan.copyGasLine', {
            structure: shortStructureName(row.source.name),
            system: systemName(row),
            gas: formatCount(needed),
          })
        ),
        t('corp.structures.fuelPlan.copyGasTotal', {
          date: fuelUntil,
          gas: formatCount(totalGas),
          volume: formatCount(totalGas * MAGMATIC_GAS_VOLUME_M3),
        })
      );
    }
    if (unknownNeeded > 0)
      lines.push(t('corp.structures.fuelPlan.unknown', { count: unknownNeeded }));
    try {
      await writeToClipboard(lines.join('\n'));
      flash('copied');
    } catch {
      flash('failed');
    }
  }

  const activeFilters = useMemo(() => {
    const active: ActiveFilter<StructureFilter>[] = [];
    if (filter.corp !== null)
      active.push({
        label: t('corp.structures.corpFilterLabel'),
        value: corporations.get(filter.corp)?.name ?? String(filter.corp),
        clear: (next) => ({ ...next, corp: null }),
      });
    if (filter.problems)
      active.push({
        label: t('corp.structures.problemsOnly'),
        clear: (next) => ({ ...next, problems: false }),
      });
    return active;
  }, [filter, corporations, t]);

  const open =
    openId === null ? null : (rows.find((row) => row.source.structureId === openId) ?? null);

  if (!snapshot.hydrated) return <Spinner />;
  const unreadable = data !== null && data.structures === null && !towers?.starbases.length;

  return (
    <div className="mx-auto max-w-page space-y-4">
      <PageHeader
        title={t('corp.structures.title')}
        meta={
          data?.fetchedAt ? (
            <DataAgeBadge date={data.fetchedAt} note={t('corp.dataAgeNote')} />
          ) : undefined
        }
        actions={
          <>
            <TableActionsMenu
              name={t('corp.structures.title')}
              tableExport={structuresExport}
              size="md"
            />
            <IconButton
              icon={<Icon.Refresh />}
              label={t('corp.structures.refresh')}
              onClick={snapshot.refresh}
              busy={snapshot.loading}
            />
          </>
        }
      />
      {towersNeedGrant && activeCharacterId !== null && (
        <GrantBanner
          characterId={activeCharacterId}
          endpoints={['getCorporationStarbases']}
          title={t('corp.structures.towersNeedGrant')}
          compact
        />
      )}
      <DataGate
        status={snapshot.loading && data === null ? 'busy' : data === null ? 'failed' : 'ok'}
        title={t('common.couldntLoad')}
        hint={t('corp.structures.loadFailedHint')}
        onRetry={snapshot.refresh}
        resetKey={snapshot.activeCharacterId}
        busy={<Spinner />}
      >
        {unreadable ? (
          <EmptyState
            title={t('corp.structures.noAccessTitle')}
            hint={t('corp.structures.noAccessHint')}
          />
        ) : (
          <div className="space-y-2">
            {data?.partlyFailed && (
              <LiveNote className="text-sm text-warning">
                {t('corp.structures.partlyFailed')}
              </LiveNote>
            )}
            {snapshot.refreshCount > 0 && snapshot.error !== null && data && (
              <CachedNotice withBadge fetchedAt={data.fetchedAt} refreshFailed />
            )}
            <FilterBar
              value={{ corp: params.corp, problems: params.problems, q: params.q }}
              onChange={(next) => setParams({ corp: next.corp, problems: next.problems })}
              active={activeFilters}
              resultCount={visible.length}
              search={
                <SearchInput
                  value={params.q}
                  onChange={(e) => setParams({ q: e.target.value })}
                  placeholder={t('corp.structures.searchPlaceholder')}
                  className="min-w-48 flex-1"
                />
              }
              actions={
                <ColumnPickerMenu
                  available={pickerIds}
                  visible={visibleColumnIds}
                  columnsById={columnsById}
                  onToggle={toggle}
                  onReset={reset}
                  buttonLabel={t('common.columnsButton')}
                  menuTitle={t('common.columnsMenuTitle')}
                  resetLabel={t('common.resetColumns')}
                />
              }
            >
              {(draft, setDraft) => (
                <>
                  <FilterField
                    label={t('corp.structures.problemsOnly')}
                    stretch={false}
                    hideCaption
                  >
                    <FilterChip
                      label={t('corp.structures.problemsOnly')}
                      count={problemCount}
                      selected={draft.problems}
                      onToggle={() => setDraft({ ...draft, problems: !draft.problems })}
                      tooltip={t('corp.structures.problemsOnlyHint')}
                      size="md"
                    />
                  </FilterField>
                  {multiCorp && (
                    <FilterField label={t('corp.structures.corpFilterLabel')}>
                      <Select
                        value={draft.corp === null ? ANY : String(draft.corp)}
                        onValueChange={(value) =>
                          setDraft({ ...draft, corp: value === ANY ? null : Number(value) })
                        }
                      >
                        <SelectTrigger
                          aria-label={t('corp.structures.corpFilterLabel')}
                          active={draft.corp !== null}
                          className="w-56"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={ANY}>{t('corp.structures.corpFilterAll')}</SelectItem>
                          {corpOptions.map(([id, corp]) => (
                            <SelectItem key={id} value={String(id)}>
                              {corpLabelText(corp)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FilterField>
                  )}
                </>
              )}
            </FilterBar>
            <Panel padded={false}>
              {rows.length === 0 ? (
                <EmptyState
                  title={t('corp.structures.empty')}
                  hint={t('corp.structures.emptyHint')}
                  className="py-8"
                />
              ) : visible.length === 0 ? (
                <EmptyState
                  title={t('corp.structures.noFilterMatches')}
                  hint={t('corp.structures.noFilterMatchesHint')}
                  className="py-8"
                  action={
                    <Button
                      size="sm"
                      onClick={() => setParams({ q: '', corp: null, problems: false })}
                    >
                      {t('common.resetFilters')}
                    </Button>
                  }
                />
              ) : (
                <TableScroll>
                  <DataTable
                    label={t('corp.structures.title')}
                    columns={shownColumns}
                    rows={visible}
                    rowKey={(row) => row.source.structureId}
                    sort={sort}
                    onSortChange={setSort}
                    onRowClick={(row) => setOpenId(row.source.structureId, { push: true })}
                    selectedRowKey={openId}
                    stackLayout="dense"
                    mobileSort
                  />
                </TableScroll>
              )}
              {visible.length > 0 && (
                <div className="space-y-1 border-t border-line px-3 py-2 text-sm">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <label className="flex items-center gap-1 text-xs text-text-dim">
                      {t('corp.structures.fuelPlan.until')}
                      <TextInput
                        type="date"
                        className="w-36"
                        value={fuelUntil}
                        min={today}
                        onChange={(event) =>
                          void setFuelUntil(event.target.value === '' ? null : event.target.value)
                        }
                      />
                    </label>
                    <LiveStatus>
                      {copied === 'copied' && t('corp.structures.fuelPlan.copied')}
                      {copied === 'failed' && t('corp.structures.fuelPlan.copyFailed')}
                    </LiveStatus>
                    <div className="ml-auto flex gap-4">
                      {hangarSummary && hangarSummary.toBuy > 0 && (
                        <button
                          type="button"
                          className={textActionClassName('')}
                          onClick={() => void copyToBuy()}
                        >
                          {t('corp.structures.fuelPlan.copyToBuy')}
                        </button>
                      )}
                      {(shoppingList.length > 0 || gasList.length > 0) && (
                        <button
                          type="button"
                          className={textActionClassName('')}
                          onClick={() => void copyList()}
                        >
                          {copied === 'copied'
                            ? t('corp.structures.fuelPlan.copied')
                            : copied === 'failed'
                              ? t('corp.structures.fuelPlan.copyFailed')
                              : t('corp.structures.fuelPlan.copy')}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
                    <span data-testid="fuel-total" className="tabular-nums">
                      {unknownNeeded < visible.length &&
                        t('corp.structures.fuelPlan.total', {
                          count: totalNeeded,
                          blocks: formatCount(totalNeeded),
                          volume: formatCount(totalNeeded * FUEL_BLOCK_VOLUME_M3),
                        })}
                      {unknownNeeded > 0 && (
                        <span className="text-text-dim">
                          {unknownNeeded < visible.length && ' · '}
                          {t('corp.structures.fuelPlan.unknown', { count: unknownNeeded })}
                        </span>
                      )}
                    </span>
                    <span data-testid="fuel-hangar" className="tabular-nums">
                      {hangarSummary
                        ? t('corp.structures.fuelPlan.inHangars', {
                            blocks: formatCount(hangarSummary.stock),
                          })
                        : `${t('corp.structures.fuelPlan.inHangarsLabel')}: ${t('corp.structures.fuelPlan.noBayAccess')}`}
                      {hangarSummary?.target && (
                        <span className="text-text-dim">
                          {' · '}
                          {t('corp.structures.fuelPlan.againstTarget', {
                            owned: formatCount(hangarSummary.target.owned),
                            target: formatCount(hangarSummary.target.target),
                          })}
                        </span>
                      )}
                    </span>
                    {hangarSummary && totalNeeded > 0 && (
                      <span data-testid="fuel-to-buy" className="tabular-nums">
                        {t(
                          unknownNeeded > 0 && unknownNeeded < visible.length
                            ? 'corp.structures.fuelPlan.toBuyAtLeast'
                            : 'corp.structures.fuelPlan.toBuy',
                          {
                            count: hangarSummary.toBuy,
                            blocks: formatCount(hangarSummary.toBuy),
                            volume: formatCount(hangarSummary.toBuy * FUEL_BLOCK_VOLUME_M3),
                          }
                        )}
                      </span>
                    )}
                    {totalGas > 0 && (
                      <span data-testid="gas-total" className="tabular-nums">
                        {t('corp.structures.fuelPlan.gasTotal', {
                          gas: formatCount(totalGas),
                          volume: formatCount(totalGas * MAGMATIC_GAS_VOLUME_M3),
                        })}
                      </span>
                    )}
                  </div>
                  {hangarPlaces.length > 0 && (
                    <div>
                      <button
                        type="button"
                        className={textActionClassName('')}
                        aria-expanded={placesOpen}
                        aria-controls={placesId}
                        onClick={() => setPlacesOpen(!placesOpen)}
                      >
                        {t(
                          placesOpen
                            ? 'corp.structures.fuelPlan.hidePlaces'
                            : 'corp.structures.fuelPlan.showPlaces',
                          { count: hangarPlaces.length }
                        )}
                      </button>
                      <Collapse open={placesOpen} id={placesId} className="pt-1">
                        <ul
                          data-testid="fuel-hangar-places"
                          className="max-h-60 divide-y divide-line overflow-y-auto text-xs"
                        >
                          {hangarPlaces.map((place) => (
                            <li key={place.id} className="flex justify-between gap-3 py-1">
                              <span className="min-w-0 truncate">{place.name}</span>
                              <span className="tabular-nums">{formatCount(place.qty)}</span>
                            </li>
                          ))}
                        </ul>
                      </Collapse>
                    </div>
                  )}
                  {noBayAccess && (
                    <p className="text-xs text-text-dim">
                      {t('corp.structures.fuelPlan.noBayAccessHint')}
                    </p>
                  )}
                </div>
              )}
            </Panel>
          </div>
        )}
      </DataGate>
      <StructureDetail
        row={open}
        onClose={() => setOpenId(null)}
        corp={open ? corpOf(open) : undefined}
        system={open ? systemOf(open) : undefined}
        typeName={
          open?.source.typeId === undefined
            ? undefined
            : snapshot.data?.typeNames.get(open.source.typeId)
        }
        extraction={
          open && !open.source.tower
            ? snapshot.data?.extractions.get(open.source.structureId)
            : undefined
        }
      />
    </div>
  );
}
