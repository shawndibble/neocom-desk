import { scalePx } from '@/lib/fontScale';
import { ChartTooltipShell } from '@/components/ui/ChartTooltipShell';
import {
  ResponsiveContainer,
  ComposedChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Area,
  Bar,
  Line,
  type TooltipContentProps,
} from 'recharts';
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useTranslation } from 'react-i18next';
import {
  DataAgeBadge,
  DataTable,
  InfoTooltip,
  LegendFilterActions,
  LegendToggle,
  type DataTableColumn,
  type LegendFilter,
} from '@/components/ui';
import { TableActionsMenu } from '@/components/ui/TableExport';
import { useTableExport } from '@/components/ui/useTableExport';
import { ColumnPickerMenu } from '@/components/ui/ColumnPickerMenu';
import {
  DEFAULT_VISIBLE_PRICE_HISTORY_COLUMNS,
  PRICE_HISTORY_COLUMN_IDS,
  leanPriceHistoryColumns,
  useVisiblePriceHistoryColumns,
  type PriceHistoryColumnId,
} from './priceHistoryColumns';
import {
  COMPACT_COUNT_Y_AXIS_WIDTH,
  COMPACT_ISK_Y_AXIS_WIDTH,
  GROUPED_NUMBER_Y_AXIS_MARGIN_LEFT,
  GROUPED_NUMBER_Y_AXIS_WIDTH,
} from '@/lib/chartAxis';
import { formatCompactNumber } from '@/lib/compactNumber';
import { formatDateTick, formatDateWithYear } from '@/lib/formatDateTick';
import { formatIsk, formatIskCompact, formatMarketIsk } from '@/lib/isk';
import { useIsPhone } from '@/lib/useIsPhone';
import { formatMeanCount, formatPriceRange, formatVolume } from './format';
import {
  compareRegionStroke,
  openPriceStroke,
  PRIMARY_REGION_STROKE,
} from './compareRegionStrokes';
import { chartOpenSideLabel, openSideLabel } from './priceHistoryLabels';
import { priceHistoryCsvColumns, type PriceHistoryTableRow } from './priceHistoryCsv';
import type { MarketHistoryPoint, MovingAveragePoint } from '@/engine/market/priceHistory';
import { joinRegionAverages } from '@/engine/market/priceHistoryCompare';
import {
  NEAR_BEST_BAND,
  SOLD_PER_DAY_WINDOW_DAYS,
  type DaysOfStockPoint,
} from '@/engine/market/daysOfStock';
import {
  joinOpenPrices,
  seriesShows,
  type OpenPriceSide,
  type PriceSeriesChoice,
  type RegionOpenSeries,
} from '@/engine/market/priceHistoryOpen';
import { TableScroll } from '@/components/ui/TableScroll';
import { destroyedAsOfDate, type DestroyedSeries } from './destroyedPerDay';
import { chartPriceDomain, type ChartRow } from './priceHistoryDomain';

export interface ComparedRegionSeries {
  regionId: number;
  name: string;
  status: 'loading' | 'error' | 'ready';
  points: readonly MovingAveragePoint[];
}

export interface DaysOfStockLine {
  station: string;
  region: string;
  shown: boolean;
  onShownChange: (shown: boolean) => void;
  loading: boolean;
  series: { from: string; points: readonly DaysOfStockPoint[] } | null;
}

interface PriceHistoryChartProps {
  points: MarketHistoryPoint[];
  itemName: string;
  movingAverage?: readonly MovingAveragePoint[];
  comparisons?: readonly ComparedRegionSeries[];
  primaryRegionName?: string;
  primaryRegionId?: number;
  openPrices?: readonly RegionOpenSeries[];
  series?: PriceSeriesChoice;
  openMissing?: ReadonlySet<number>;
  destroyed?: DestroyedSeries | null;
  daysOfStock?: DaysOfStockLine | null;
}

const NO_COMPARISONS: readonly ComparedRegionSeries[] = [];
const NO_OPEN: readonly RegionOpenSeries[] = [];
const NO_MISSING: ReadonlySet<number> = new Set();

interface OpenLine {
  regionId: number;
  label: string | undefined;
  region: { color: string; dash: string | undefined };
  primary: boolean;
}

const SIDES: readonly OpenPriceSide[] = ['buy', 'sell'];

const DASH = '—';

const SYNC_ID = 'market-price-history';

const BAND_FILL_OPACITY = 0.14;

const CURVE_TYPE = 'linear';

const PLOT_MARGIN_RIGHT = 8;

const AXIS_TICK = { fontSize: '0.6875rem', fill: 'var(--color-text-dim)' };

const NO_HIDDEN: ReadonlySet<string> = new Set();

const STOCK_KEY = 'daysOfStock';

const STOCK_HIDDEN: ReadonlySet<string> = new Set([STOCK_KEY]);

const STOCK_STROKE = { color: 'var(--color-text)', dash: '8 4', width: 1.5 };

const openKey = (regionId: number, side: OpenPriceSide) => `${side}-${regionId}`;

const regionKey = (regionId: number) => `region-${regionId}`;

function priceTickDecimals(span: number): number {
  if (span < 1) return 3;
  if (span < 10) return 2;
  if (span < 100) return 1;
  return 0;
}

function averageLabel(
  t: (key: string, options?: Record<string, unknown>) => string,
  region?: string
) {
  return region
    ? t('market.priceHistory.regionAverage', { region })
    : t('market.priceHistory.average');
}

export function HistoryTooltip({
  active,
  payload,
  label,
  comparisons,
  primaryAverageLabel,
  comparedAverageLabel,
  openLines,
  series,
  hidden = NO_HIDDEN,
  showsStock = false,
}: TooltipContentProps & {
  comparisons: readonly ComparedRegionSeries[];
  primaryAverageLabel: string;
  comparedAverageLabel: (c: ComparedRegionSeries) => string;
  openLines: readonly OpenLine[];
  series: PriceSeriesChoice;
  hidden?: ReadonlySet<string>;
  showsStock?: boolean;
}): React.ReactElement | null {
  const { t } = useTranslation();
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload as ChartRow | undefined;
  if (!point) return null;
  const drawn = comparisons.filter((c) => c.status === 'ready');
  const primaryOpen = openLines.find((l) => l.primary);
  const shows = (key: string) => !hidden.has(key);
  const sideRows = (line: OpenLine) =>
    SIDES.filter((side) => seriesShows(series, side) && shows(openKey(line.regionId, side))).map(
      (side) => {
        const value = point[side][line.regionId];
        return (
          <p key={`${line.regionId}-${side}`}>
            {chartOpenSideLabel(t, side, line.label)}:{' '}
            {value === undefined ? t('market.priceHistory.noOrders') : formatMarketIsk(value)}
          </p>
        );
      }
    );
  return (
    <ChartTooltipShell>
      <p className="font-semibold text-text">{label}</p>
      {primaryOpen && sideRows(primaryOpen)}
      {point.average !== undefined && (
        <>
          {!primaryOpen && shows('average') && (
            <p>
              {primaryAverageLabel}: {formatMarketIsk(point.average)}
            </p>
          )}
          {shows('range') && (
            <p>
              {t('market.priceHistory.tradedRange')}:{' '}
              {formatPriceRange(point.lowest ?? 0, point.highest ?? 0)}
            </p>
          )}
          {shows('volume') && (
            <p>
              {t('market.priceHistory.volume')}: {formatVolume(point.volume ?? 0)}
            </p>
          )}
          {shows('orderCount') && (
            <p>
              {t('market.priceHistory.orderCount')}: {formatVolume(point.orderCount ?? 0)}
            </p>
          )}
        </>
      )}
      {point.destroyed !== undefined && shows('destroyed') && (
        <p>
          {t('market.priceHistory.destroyed')}: {formatVolume(point.destroyed)}
        </p>
      )}
      {showsStock && point.daysOfStock && (
        <p>
          {t('market.priceHistory.daysOfStockRow', {
            days: formatMeanCount(point.daysOfStock.days),
            units: formatVolume(point.daysOfStock.units),
            sold: formatVolume(Math.round(point.daysOfStock.soldPerDay)),
          })}
        </p>
      )}
      {drawn.map((c) => {
        const open = openLines.find((l) => l.regionId === c.regionId);
        if (open) return <Fragment key={c.regionId}>{sideRows(open)}</Fragment>;
        if (!shows(regionKey(c.regionId))) return null;
        const value = point.comparison[c.regionId];
        return (
          <p key={c.regionId}>
            {comparedAverageLabel(c)}:{' '}
            {value === undefined ? t('market.priceHistory.noTrades') : formatMarketIsk(value)}
          </p>
        );
      })}
    </ChartTooltipShell>
  );
}

interface LegendItemProps {
  label: string;
  shape: 'swatch' | 'line' | 'dashed';
  color: string;
  opacity?: number;
  dash?: string;
  width?: number;
  note?: ReactNode;
  filterKey?: string;
  filter?: LegendFilter;
}

function LegendItem({
  label,
  shape,
  color,
  opacity = 1,
  dash,
  width = 2,
  note,
  filterKey,
  filter,
}: LegendItemProps) {
  const toggles = filter !== undefined && filterKey !== undefined;
  const shown = !toggles || !filter.hidden.has(filterKey);
  const glyph = (
    <>
      <svg width="14" height="8" aria-hidden="true" className="shrink-0">
        {shape === 'swatch' ? (
          <rect
            x="0.5"
            y="0.5"
            width="13"
            height="7"
            fill={color}
            fillOpacity={shown ? opacity : 0}
            stroke={color}
          />
        ) : (
          <line
            x1="0"
            y1="4"
            x2="14"
            y2="4"
            stroke={color}
            strokeWidth={width}
            strokeDasharray={dash ?? (shape === 'dashed' ? '4 3' : undefined)}
          />
        )}
      </svg>
      {label}
    </>
  );
  return (
    <span className="flex items-center gap-1.5">
      {toggles ? (
        <LegendToggle filterKey={filterKey} filter={filter}>
          {glyph}
        </LegendToggle>
      ) : (
        glyph
      )}
      {note}
    </span>
  );
}

function OpenLegend({
  line,
  series,
  filter,
}: {
  line: OpenLine;
  series: PriceSeriesChoice;
  filter: LegendFilter;
}) {
  const { t } = useTranslation();
  return (
    <>
      {SIDES.filter((side) => seriesShows(series, side)).map((side) => (
        <li key={side}>
          <LegendItem
            label={chartOpenSideLabel(t, side, line.label)}
            shape="line"
            color={openPriceStroke(line.region, side).color}
            dash={openPriceStroke(line.region, side).dash}
            width={openPriceStroke(line.region, side).width}
            filterKey={openKey(line.regionId, side)}
            filter={filter}
          />
        </li>
      ))}
    </>
  );
}

export default function PriceHistoryChart({
  points,
  itemName,
  movingAverage = [],
  comparisons = NO_COMPARISONS,
  primaryRegionName,
  primaryRegionId,
  openPrices = NO_OPEN,
  series = 'both',
  openMissing = NO_MISSING,
  destroyed = null,
  daysOfStock = null,
}: PriceHistoryChartProps) {
  const { t } = useTranslation();
  const isPhone = useIsPhone();
  const priceAxisWidth = scalePx(isPhone ? COMPACT_ISK_Y_AXIS_WIDTH : GROUPED_NUMBER_Y_AXIS_WIDTH);
  const ordersAxisWidth = isPhone ? 0 : scalePx(COMPACT_COUNT_Y_AXIS_WIDTH);
  const [hiddenFor, setHiddenFor] = useState({ itemName, hidden: NO_HIDDEN });
  const hidden = hiddenFor.itemName === itemName ? hiddenFor.hidden : NO_HIDDEN;
  const legendFilter = useMemo<LegendFilter>(
    () => ({ hidden, onHiddenChange: (next) => setHiddenFor({ itemName, hidden: next }) }),
    [hidden, itemName]
  );
  const shows = (key: string) => !hidden.has(key);

  const drawnComparisons = useMemo(
    () => comparisons.filter((c) => c.status === 'ready'),
    [comparisons]
  );
  const openLines = useMemo<OpenLine[]>(() => {
    const stationOf = new Map(
      openPrices.filter((o) => o.points.length > 0).map((o) => [o.regionId, o.station])
    );
    const named = drawnComparisons.length > 0;
    const labelOf = (regionId: number, name: string | undefined) =>
      stationOf.get(regionId) ?? (named ? name : undefined);
    const lines: OpenLine[] = [];
    if (primaryRegionId !== undefined && stationOf.has(primaryRegionId)) {
      lines.push({
        regionId: primaryRegionId,
        label: labelOf(primaryRegionId, primaryRegionName),
        region: PRIMARY_REGION_STROKE,
        primary: true,
      });
    }
    comparisons.forEach((c, slot) => {
      if (c.status === 'ready' && stationOf.has(c.regionId)) {
        lines.push({
          regionId: c.regionId,
          label: labelOf(c.regionId, c.name),
          region: compareRegionStroke(slot),
          primary: false,
        });
      }
    });
    return lines;
  }, [openPrices, primaryRegionId, primaryRegionName, comparisons, drawnComparisons]);
  const drawsOpen = series !== 'average';
  const drawnOpenLines = useMemo(() => (drawsOpen ? openLines : []), [drawsOpen, openLines]);
  const primaryHasOpen = openLines.some((l) => l.primary);
  const primaryOpen = drawnOpenLines.some((l) => l.primary);
  const compared = drawnComparisons.length > 0;
  const lacksOpen = (regionId: number | undefined) =>
    drawsOpen && regionId !== undefined && openMissing.has(regionId);
  const lineAverageLabel = (regionId: number | undefined, region: string | undefined) => {
    if (!lacksOpen(regionId)) return averageLabel(t, region);
    return region
      ? t('market.priceHistory.regionAverageNoOrderData', { region })
      : t('market.priceHistory.averageNoOrderData');
  };
  const comparedAverageLabel = (c: ComparedRegionSeries) => lineAverageLabel(c.regionId, c.name);
  const tradedRangeLabel = t('market.priceHistory.tradedRange');
  const noOrderDataTip = (regionId: number | undefined, label: string) =>
    lacksOpen(regionId) ? (
      <InfoTooltip
        glyph="info"
        label={t('common.aboutLabel', { label })}
        content={t('market.priceHistory.noOrderDataTip')}
      />
    ) : undefined;
  const joined = useMemo(() => {
    const ids = new Set(openLines.map((l) => l.regionId));
    return joinOpenPrices(
      joinRegionAverages(points, drawnComparisons),
      openPrices.filter((o) => ids.has(o.regionId))
    );
  }, [points, drawnComparisons, openPrices, openLines]);

  const stockSeries = daysOfStock?.shown ? daysOfStock.series : null;
  const chartData = useMemo<ChartRow[]>(() => {
    const maByDate = new Map(movingAverage.map((p) => [p.date, p.average]));
    const stockByDate = new Map(stockSeries?.points.map((p) => [p.date, p]));
    return joined.map(({ date, primary, averages, buy, sell }) => ({
      ...primary,
      date,
      dateLabel: formatDateTick(date),
      range: primary ? [primary.lowest, primary.highest] : undefined,
      movingAverage: maByDate.get(date),
      comparison: averages,
      buy,
      sell,
      destroyed:
        destroyed && date >= destroyed.from && date <= destroyed.asOf
          ? (destroyed.counts.get(date) ?? 0)
          : undefined,
      daysOfStock: stockByDate.get(date),
    }));
  }, [joined, movingAverage, destroyed, stockSeries]);
  const drawsDestroyed = chartData.some((row) => row.destroyed !== undefined);
  const drawsStock = chartData.some((row) => row.daysOfStock !== undefined);
  const stockFilter = useMemo<LegendFilter | null>(
    () =>
      daysOfStock && {
        hidden: daysOfStock.shown ? NO_HIDDEN : STOCK_HIDDEN,
        onHiddenChange: (next) => daysOfStock.onShownChange(!next.has(STOCK_KEY)),
      },
    [daysOfStock]
  );
  const stockLabel = daysOfStock
    ? t('market.priceHistory.daysOfStockAt', { station: daysOfStock.station })
    : '';

  const tableRows = useMemo<PriceHistoryTableRow[]>(
    () =>
      joined.flatMap(({ date, primary, averages, buy, sell }) =>
        primary || Object.keys(buy).length > 0 || Object.keys(sell).length > 0
          ? [{ ...primary, date, comparison: averages, buy, sell }]
          : []
      ),
    [joined]
  );

  const shownSides = SIDES.filter((side) => seriesShows(series, side));
  const shownOpen = drawnOpenLines.flatMap((line) =>
    shownSides
      .filter((side) => !hidden.has(openKey(line.regionId, side)))
      .map((side) => ({ regionId: line.regionId, side }))
  );
  const averagedComparisons = drawnComparisons.filter(
    (c) => !drawnOpenLines.some((l) => l.regionId === c.regionId)
  );
  const shownComparisonIds = averagedComparisons
    .map((c) => c.regionId)
    .filter((id) => !hidden.has(regionKey(id)));
  const priceDomain = chartPriceDomain(chartData, {
    range: shows('range'),
    average: !primaryOpen && shows('average'),
    movingAverage: !primaryOpen && shows('movingAverage'),
    comparisonIds: shownComparisonIds,
    open: shownOpen,
  });
  const drawsPrice =
    shows('range') ||
    (!primaryOpen && shows('average')) ||
    (movingAverage.length > 0 && !primaryOpen && shows('movingAverage')) ||
    shownComparisonIds.length > 0 ||
    shownOpen.length > 0;

  const priceDecimals =
    priceDomain[0] >= 10_000 ? 0 : priceTickDecimals(priceDomain[1] - priceDomain[0]);

  const storedColumns = useVisiblePriceHistoryColumns((state) => state.value);
  const setStoredColumns = useVisiblePriceHistoryColumns((state) => state.setValue);
  useHydratedStore(useVisiblePriceHistoryColumns);
  const visibleColumns =
    isPhone && storedColumns === DEFAULT_VISIBLE_PRICE_HISTORY_COLUMNS
      ? leanPriceHistoryColumns(primaryHasOpen)
      : storedColumns;

  const dateColumn = useMemo<DataTableColumn<PriceHistoryTableRow>>(
    () => ({
      id: 'date',
      header: t('market.priceHistory.date'),
      stickyStart: true,
      render: (p) => <span className="whitespace-nowrap">{p.date}</span>,
      sortValue: (p) => p.date,
    }),
    [t]
  );
  const columnsById = useMemo<
    Record<PriceHistoryColumnId, DataTableColumn<PriceHistoryTableRow>[]>
  >(() => {
    const priceCell = (value: number | undefined) =>
      value === undefined ? t('market.priceHistory.noOrders') : formatMarketIsk(value);
    const sideColumn = (
      line: OpenLine,
      side: OpenPriceSide
    ): DataTableColumn<PriceHistoryTableRow> => ({
      id: `${side}-${line.regionId}`,
      header: openSideLabel(t, side, line.label),
      render: (p) => priceCell(p[side]?.[line.regionId]),
      sortValue: (p) => p[side]?.[line.regionId],
    });
    const primaryLine = openLines.find((l) => l.primary);
    return {
      average: [
        {
          id: 'average',
          header: t('market.priceHistory.average'),
          render: (p) => (p.average === undefined ? DASH : formatMarketIsk(p.average)),
          sortValue: (p) => p.average,
        },
      ],
      buy: primaryLine ? [sideColumn(primaryLine, 'buy')] : [],
      sell: primaryLine ? [sideColumn(primaryLine, 'sell')] : [],
      range: [
        {
          id: 'range',
          header: t('market.priceHistory.priceRange'),
          render: (p) =>
            p.lowest === undefined || p.highest === undefined
              ? DASH
              : formatPriceRange(p.lowest, p.highest),
          sortValue: (p) => p.highest,
        },
      ],
      volume: [
        {
          id: 'volume',
          header: t('market.priceHistory.volume'),
          render: (p) => (p.volume === undefined ? DASH : formatVolume(p.volume)),
          sortValue: (p) => p.volume,
        },
      ],
      orderCount: [
        {
          id: 'orderCount',
          header: t('market.priceHistory.orderCount'),
          render: (p) => (p.orderCount === undefined ? DASH : formatVolume(p.orderCount)),
          sortValue: (p) => p.orderCount,
        },
      ],
      compared: drawnComparisons.flatMap((c): DataTableColumn<PriceHistoryTableRow>[] => {
        const line = openLines.find((l) => l.regionId === c.regionId);
        if (line) return SIDES.map((side) => sideColumn(line, side));
        return [
          {
            id: `region-${c.regionId}`,
            header: averageLabel(t, c.name),
            render: (p) => {
              const value = p.comparison?.[c.regionId];
              return value === undefined
                ? t('market.priceHistory.noTrades')
                : formatMarketIsk(value);
            },
            sortValue: (p) => p.comparison?.[c.regionId],
          },
        ];
      }),
    };
  }, [t, drawnComparisons, openLines]);
  const availableColumns = useMemo(
    () => PRICE_HISTORY_COLUMN_IDS.filter((id) => columnsById[id].length > 0),
    [columnsById]
  );
  const columns = useMemo(
    () => [
      dateColumn,
      ...availableColumns
        .filter((id) => visibleColumns.includes(id))
        .flatMap((id) => columnsById[id]),
    ],
    [dateColumn, availableColumns, visibleColumns, columnsById]
  );
  const pickerColumns = useMemo(() => {
    const entries = availableColumns.map((id) => {
      const first = columnsById[id][0]!;
      return [
        id,
        id === 'compared' ? { ...first, header: t('market.priceHistory.columnCompared') } : first,
      ] as const;
    });
    return Object.fromEntries(entries) as Record<
      PriceHistoryColumnId,
      DataTableColumn<PriceHistoryTableRow>
    >;
  }, [availableColumns, columnsById, t]);
  function toggleColumn(id: PriceHistoryColumnId) {
    void setStoredColumns(
      visibleColumns.includes(id)
        ? visibleColumns.filter((existing) => existing !== id)
        : [...visibleColumns, id]
    );
  }

  const csvColumns = useMemo(
    () =>
      priceHistoryCsvColumns(
        t,
        drawnComparisons.map(({ regionId, name }) => ({
          regionId,
          name,
          open: openLines.some((l) => l.regionId === regionId),
        })),
        openLines.map((l) => ({ regionId: l.regionId, name: l.label }))
      ),
    [t, drawnComparisons, openLines]
  );
  const tableExport = useTableExport<PriceHistoryTableRow>({
    surface: 'market-price-history',
    rows: tableRows,
    columns: csvColumns,
  });
  const legendKeys = [
    'range',
    ...(primaryOpen ? [] : ['average']),
    ...(movingAverage.length > 0 && !primaryOpen ? ['movingAverage'] : []),
    'volume',
    'orderCount',
    ...(drawsDestroyed && destroyed ? ['destroyed'] : []),
    ...drawnOpenLines.flatMap((line) => shownSides.map((side) => openKey(line.regionId, side))),
    ...averagedComparisons.filter((c) => c.points.length > 0).map((c) => regionKey(c.regionId)),
  ];
  const primaryAverageLabel = lineAverageLabel(
    primaryRegionId,
    compared ? primaryRegionName : undefined
  );
  const historyTooltip = (props: TooltipContentProps) => (
    <HistoryTooltip
      {...props}
      comparisons={comparisons}
      primaryAverageLabel={primaryAverageLabel}
      comparedAverageLabel={comparedAverageLabel}
      openLines={drawnOpenLines}
      series={series}
      hidden={hidden}
      showsStock={drawsStock}
    />
  );

  return (
    <div>
      <div role="img" aria-label={t('market.priceHistory.chartLabel', { item: itemName })}>
        <div className={isPhone ? 'h-48 w-full' : 'h-56 w-full'}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={chartData}
              syncId={SYNC_ID}
              margin={{
                top: 8,
                right: PLOT_MARGIN_RIGHT + (drawsStock ? 0 : ordersAxisWidth),
                left: GROUPED_NUMBER_Y_AXIS_MARGIN_LEFT,
                bottom: 0,
              }}
            >
              <CartesianGrid stroke="var(--color-line)" strokeDasharray="3 3" />
              <XAxis dataKey="dateLabel" height={0} tick={false} axisLine={false} />
              <YAxis
                stroke="var(--color-accent)"
                tick={drawsPrice ? AXIS_TICK : false}
                width={priceAxisWidth}
                domain={priceDomain}
                tickFormatter={(value: number) =>
                  isPhone && priceDecimals === 0
                    ? formatIskCompact(value)
                    : formatIsk(value, priceDecimals)
                }
              />
              {drawsStock && (
                <YAxis
                  yAxisId={STOCK_KEY}
                  orientation="right"
                  hide={isPhone}
                  stroke={STOCK_STROKE.color}
                  tick={AXIS_TICK}
                  width={ordersAxisWidth}
                  domain={[0, 'auto']}
                  tickFormatter={(value: number) => formatCompactNumber(value)}
                />
              )}
              <Tooltip content={historyTooltip} />
              {shows('range') && (
                <Area
                  isAnimationActive={false}
                  type={CURVE_TYPE}
                  dataKey="range"
                  stroke="none"
                  fill="var(--color-accent-dim)"
                  fillOpacity={BAND_FILL_OPACITY}
                  connectNulls
                  name={tradedRangeLabel}
                />
              )}
              {!primaryOpen && shows('average') && (
                <Line
                  isAnimationActive={false}
                  type={CURVE_TYPE}
                  dataKey="average"
                  stroke={PRIMARY_REGION_STROKE.color}
                  strokeWidth={2}
                  dot={false}
                  connectNulls
                  name={primaryAverageLabel}
                />
              )}
              {drawnOpenLines.flatMap((line) =>
                shownSides
                  .filter((side) => shows(openKey(line.regionId, side)))
                  .map((side) => (
                    <Line
                      key={openKey(line.regionId, side)}
                      isAnimationActive={false}
                      type={CURVE_TYPE}
                      dataKey={(row: ChartRow) => row[side][line.regionId]}
                      stroke={openPriceStroke(line.region, side).color}
                      strokeWidth={openPriceStroke(line.region, side).width}
                      strokeDasharray={openPriceStroke(line.region, side).dash}
                      dot={false}
                      name={chartOpenSideLabel(t, side, line.label)}
                    />
                  ))
              )}
              {movingAverage.length > 0 && !primaryOpen && shows('movingAverage') && (
                <Line
                  isAnimationActive={false}
                  type={CURVE_TYPE}
                  dataKey="movingAverage"
                  stroke="var(--color-text-dim)"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  dot={false}
                  connectNulls
                  name={t('market.priceHistory.movingAverage')}
                />
              )}
              {comparisons.map((c, slot) =>
                c.status === 'ready' &&
                shows(regionKey(c.regionId)) &&
                !drawnOpenLines.some((l) => l.regionId === c.regionId) ? (
                  <Line
                    key={c.regionId}
                    isAnimationActive={false}
                    type={CURVE_TYPE}
                    dataKey={(row: ChartRow) => row.comparison[c.regionId]}
                    stroke={compareRegionStroke(slot).color}
                    strokeWidth={1.5}
                    strokeDasharray={compareRegionStroke(slot).dash}
                    dot={false}
                    connectNulls
                    name={comparedAverageLabel(c)}
                  />
                ) : null
              )}
              {drawsStock && (
                <Line
                  isAnimationActive={false}
                  yAxisId={STOCK_KEY}
                  type={CURVE_TYPE}
                  dataKey={(row: ChartRow) => row.daysOfStock?.days}
                  stroke={STOCK_STROKE.color}
                  strokeWidth={STOCK_STROKE.width}
                  strokeDasharray={STOCK_STROKE.dash}
                  dot={false}
                  name={stockLabel}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <div className={isPhone ? 'h-24 w-full' : 'h-28 w-full'}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={chartData}
              syncId={SYNC_ID}
              margin={{
                top: 4,
                right: PLOT_MARGIN_RIGHT,
                left: GROUPED_NUMBER_Y_AXIS_MARGIN_LEFT,
                bottom: 0,
              }}
            >
              <CartesianGrid stroke="var(--color-line)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="dateLabel" stroke="var(--color-text-dim)" tick={AXIS_TICK} />
              <Tooltip content={drawsPrice ? () => null : historyTooltip} />
              <YAxis
                yAxisId="volume"
                stroke="var(--color-text-dim)"
                tick={shows('volume') ? AXIS_TICK : false}
                width={priceAxisWidth}
                tickFormatter={(value: number) =>
                  isPhone ? formatCompactNumber(value) : formatVolume(value)
                }
              />
              <YAxis
                yAxisId="orders"
                orientation="right"
                hide={isPhone}
                stroke="var(--color-series-order-count)"
                tick={shows('orderCount') ? AXIS_TICK : false}
                width={ordersAxisWidth}
                tickFormatter={(value: number) => formatCompactNumber(value)}
              />
              <YAxis yAxisId="destroyed" hide />
              {shows('volume') && (
                <Bar
                  isAnimationActive={false}
                  yAxisId="volume"
                  dataKey="volume"
                  fill="var(--color-line-bright)"
                  name={t('market.priceHistory.volume')}
                />
              )}
              {shows('orderCount') && (
                <Line
                  isAnimationActive={false}
                  yAxisId="orders"
                  type={CURVE_TYPE}
                  dataKey="orderCount"
                  stroke="var(--color-series-order-count)"
                  strokeWidth={1.5}
                  dot={false}
                  connectNulls
                  name={t('market.priceHistory.orderCount')}
                />
              )}
              {drawsDestroyed && shows('destroyed') && (
                <Line
                  isAnimationActive={false}
                  yAxisId="destroyed"
                  type={CURVE_TYPE}
                  dataKey="destroyed"
                  stroke="var(--color-text)"
                  strokeWidth={1.5}
                  strokeDasharray="1 3"
                  dot={false}
                  connectNulls
                  name={t('market.priceHistory.destroyed')}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pr-3 md:flex-nowrap">
        <ul className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 px-3 pt-2 pb-1 text-[0.6875rem] text-text-dim">
          <li>
            <LegendItem
              label={tradedRangeLabel}
              shape="swatch"
              color="var(--color-accent-dim)"
              opacity={BAND_FILL_OPACITY}
              filterKey="range"
              filter={legendFilter}
              note={
                <InfoTooltip
                  label={t('common.aboutLabel', { label: tradedRangeLabel })}
                  content={
                    drawnOpenLines.length > 0
                      ? t('market.priceHistory.tradedRangeAtCloseTip')
                      : t('market.priceHistory.tradedRangeTip')
                  }
                />
              }
            />
          </li>
          {primaryOpen ? (
            <OpenLegend
              line={drawnOpenLines.find((l) => l.primary)!}
              series={series}
              filter={legendFilter}
            />
          ) : (
            <li>
              <LegendItem
                label={primaryAverageLabel}
                shape="line"
                color={PRIMARY_REGION_STROKE.color}
                filterKey="average"
                filter={legendFilter}
                note={noOrderDataTip(primaryRegionId, primaryAverageLabel)}
              />
            </li>
          )}
          {movingAverage.length > 0 && !primaryOpen && (
            <li>
              <LegendItem
                label={t('market.priceHistory.movingAverage')}
                shape="dashed"
                color="var(--color-text-dim)"
                filterKey="movingAverage"
                filter={legendFilter}
              />
            </li>
          )}
          <li>
            <LegendItem
              label={t('market.priceHistory.volume')}
              shape="swatch"
              color="var(--color-line-bright)"
              filterKey="volume"
              filter={legendFilter}
            />
          </li>
          <li>
            <LegendItem
              label={t('market.priceHistory.orderCount')}
              shape="line"
              color="var(--color-series-order-count)"
              filterKey="orderCount"
              filter={legendFilter}
            />
          </li>
          {drawsDestroyed && destroyed && (
            <li>
              <LegendItem
                label={t('market.priceHistory.destroyed')}
                shape="dashed"
                dash="1 3"
                color="var(--color-text)"
                filterKey="destroyed"
                filter={legendFilter}
                note={
                  <>
                    <InfoTooltip
                      label={t('common.aboutLabel', { label: t('market.priceHistory.destroyed') })}
                      content={t('market.priceHistory.destroyedTip')}
                    />
                    <DataAgeBadge date={destroyedAsOfDate(destroyed)} />
                  </>
                }
              />
            </li>
          )}
          {daysOfStock && stockFilter && (
            <li>
              <LegendItem
                label={stockLabel}
                shape="line"
                color={STOCK_STROKE.color}
                dash={STOCK_STROKE.dash}
                width={STOCK_STROKE.width}
                filterKey={STOCK_KEY}
                filter={stockFilter}
                note={
                  daysOfStock.shown &&
                  !daysOfStock.loading &&
                  (daysOfStock.series ? (
                    <>
                      <span>
                        {t('market.priceHistory.daysOfStockFrom', {
                          date: formatDateWithYear(daysOfStock.series.from),
                        })}
                      </span>
                      <InfoTooltip
                        label={t('common.aboutLabel', { label: stockLabel })}
                        content={t('market.priceHistory.daysOfStockTip', {
                          station: daysOfStock.station,
                          region: daysOfStock.region,
                          percent: Math.round(NEAR_BEST_BAND * 100),
                          window: SOLD_PER_DAY_WINDOW_DAYS,
                        })}
                      />
                    </>
                  ) : (
                    <span>{t('market.priceHistory.daysOfStockNone')}</span>
                  ))
                }
              />
            </li>
          )}
          {comparisons.map((c, slot) => {
            const stroke = compareRegionStroke(slot);
            const open = drawnOpenLines.find((l) => l.regionId === c.regionId);
            if (open)
              return (
                <OpenLegend key={c.regionId} line={open} series={series} filter={legendFilter} />
              );
            const label =
              c.status === 'loading'
                ? t('market.priceHistory.compareLoading', { region: c.name })
                : c.status === 'error'
                  ? t('market.priceHistory.compareFailed', { region: c.name })
                  : c.points.length === 0
                    ? t('market.priceHistory.compareEmpty', { region: c.name })
                    : comparedAverageLabel(c);
            const drawn = c.status === 'ready' && c.points.length > 0;
            return (
              <li key={c.regionId}>
                <LegendItem
                  label={label}
                  shape="line"
                  color={stroke.color}
                  dash={stroke.dash}
                  filterKey={drawn ? regionKey(c.regionId) : undefined}
                  filter={legendFilter}
                  note={drawn ? noOrderDataTip(c.regionId, label) : undefined}
                />
              </li>
            );
          })}
        </ul>
        <div className="ml-auto flex items-center gap-1">
          <LegendFilterActions
            keys={legendKeys}
            filter={legendFilter}
            className="mr-2 text-[0.6875rem]"
          />
          <ColumnPickerMenu
            rows={tableRows}
            available={availableColumns}
            visible={visibleColumns}
            columnsById={pickerColumns}
            onToggle={toggleColumn}
            buttonLabel={t('market.priceHistory.columnsButton')}
            menuTitle={t('market.priceHistory.columnsMenuTitle')}
            size="sm"
          />
          <TableActionsMenu name={t('market.tabHistory')} tableExport={tableExport} />
        </div>
      </div>

      <TableScroll>
        <DataTable
          hideEmptyColumns
          {...tableExport.tableProps}
          columns={columns}
          rows={tableRows}
          rowKey={(p) => p.date}
          label={t('market.priceHistory.chartLabel', { item: itemName })}
          responsive="table"
          defaultSort={{ columnId: 'date', direction: 'asc' }}
        />
      </TableScroll>
    </div>
  );
}
