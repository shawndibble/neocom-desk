import type { TFunction } from 'i18next';
import { scalePx } from '@/lib/fontScale';
import { ChartTooltipShell } from '@/components/ui/ChartTooltipShell';
import { Eyebrow } from '@/components/ui/Eyebrow';
import {
  ResponsiveContainer,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  Bar,
  LabelList,
  type TooltipContentProps,
} from 'recharts';
import { useMemo, type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTable, Panel, type DataTableColumn } from '@/components/ui';
import {
  COMPACT_ISK_Y_AXIS_MARGIN_LEFT,
  COMPACT_ISK_Y_AXIS_WIDTH,
  COMPACT_COUNT_Y_AXIS_WIDTH,
} from '@/lib/chartAxis';
import { formatIsk, formatIskCompact } from '@/lib/isk';
import { formatCompactNumber } from '@/lib/compactNumber';
import {
  topTypesWithOther,
  topValuesWithOther,
  type RankedType,
  type ValueRanked,
} from './topTypes';
import type { DailyMetricPoint } from './chartAggregation';
import { useMiningTaxCompressedOre } from './oreForm';
import type { ChartMetric } from './chartMetricPref';
import { formatDateTick } from '@/lib/formatDateTick';
import { createNumberFormat } from '@/lib/numberLocale';

const formatFull = createNumberFormat({ maximumFractionDigits: 3 });

export interface DailyRatePoint {
  date: string;
  iskValue: number;
}

export type TypeComparisonPoint = RankedType;

const TOP_TYPE_LIMIT = 8;

interface ComparisonBar extends TypeComparisonPoint {
  folded?: TypeComparisonPoint[];
}

interface MiningYieldChartsProps {
  metric: ChartMetric;
  dailyRate: DailyRatePoint[];
  dailyVolume: DailyMetricPoint[];
  dailyCount: DailyMetricPoint[];
  typeComparison: TypeComparisonPoint[];
  typeVolumeComparison: ValueRanked[];
  typeCountComparison: ValueRanked[];
  showRefining: boolean;
  valueSide: string;
}

interface MetricComparisonBar extends ValueRanked {
  folded?: ValueRanked[];
}

type MetricKind = 'volume' | 'count';

function formatMetricCompact(metric: MetricKind, value: number): string {
  return metric === 'volume' ? `${formatCompactNumber(value)} m³` : formatCompactNumber(value);
}

function formatMetricFull(metric: MetricKind, value: number): string {
  return metric === 'volume' ? `${formatFull(value)} m³` : formatFull(value);
}

interface RateSpec {
  valueOf: (point: never) => number;
  tooltip: (value: number) => string;
  valueLabelKey: string;
  basisKey: string;
}

const ISK_RATE_SPEC: RateSpec = {
  valueOf: (point: DailyRatePoint) => point.iskValue,
  tooltip: (value) => `${formatIsk(value, 0)} ISK`,
  valueLabelKey: 'miningTax.overview.iskDay',
  basisKey: 'miningTax.overview.dayChartBasis',
};

function metricRateSpec(metric: MetricKind): RateSpec {
  return {
    valueOf: (point: DailyMetricPoint) => point.value,
    tooltip: (value) => formatMetricCompact(metric, value),
    valueLabelKey:
      metric === 'volume' ? 'miningTax.overview.m3PerDay' : 'miningTax.overview.countPerDay',
    basisKey:
      metric === 'volume'
        ? 'miningTax.overview.dayChartBasisVolume'
        : 'miningTax.overview.dayChartBasisCount',
  };
}

export function RateTooltip({
  active,
  payload,
  label,
  metric = 'isk',
  basisKey,
}: TooltipContentProps & { metric?: ChartMetric; basisKey?: string }): ReactElement | null {
  const { t } = useTranslation();
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload as (DailyRatePoint & DailyMetricPoint) | undefined;
  if (!point) return null;
  const spec = metric === 'isk' ? ISK_RATE_SPEC : metricRateSpec(metric);
  return (
    <ChartTooltipShell>
      <p className="font-semibold text-text">
        {typeof label === 'string' ? formatDateTick(label) : ''}
      </p>
      <p>
        {t(spec.valueLabelKey)}: {spec.tooltip(spec.valueOf(point as never))}
      </p>
      <p className="text-text-dim">{t(basisKey ?? spec.basisKey)}</p>
    </ChartTooltipShell>
  );
}

interface CompareRow {
  typeId: number;
  typeName: string;
  rawValue: number;
  refineValue: number;
  value: number;
  folded?: CompareRow[];
}

interface CompareSeries {
  label: string;
  valueOf: (type: CompareRow) => number;
  full: (value: number) => string;
  compact: (value: number) => string;
}

function compareSeries(
  t: TFunction,
  metric: ChartMetric,
  showRefining: boolean,
  valueSide: string
): CompareSeries[] {
  if (metric === 'volume' || metric === 'count') {
    return [
      {
        label: t(
          metric === 'volume' ? 'miningTax.overview.volumeTotal' : 'miningTax.overview.countTotal'
        ),
        valueOf: (type) => type.value,
        full: (value) => formatMetricCompact(metric, value),
        compact: (value) => formatMetricCompact(metric, value),
      },
    ];
  }
  const isk = {
    full: (value: number) => `${formatIsk(value, 0)} ISK`,
    compact: formatIskCompact,
  };
  return [
    {
      label: t('miningTax.overview.oreValue', { side: valueSide }),
      valueOf: (type) => type.rawValue,
      ...isk,
    },
    ...(showRefining
      ? [
          {
            label: t('miningTax.overview.refineValue'),
            valueOf: (type: CompareRow) => type.refineValue,
            ...isk,
          },
        ]
      : []),
  ];
}

function CompareTooltip({
  active,
  payload,
  metric,
  showRefining,
  valueSide,
}: TooltipContentProps & {
  metric: ChartMetric;
  showRefining: boolean;
  valueSide: string;
}): ReactElement | null {
  const { t } = useTranslation();
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload as CompareRow | undefined;
  if (!point) return null;
  const series = compareSeries(t, metric, showRefining, valueSide);
  return (
    <ChartTooltipShell>
      <p className="font-semibold text-text">{point.typeName}</p>
      {series.map((s) => (
        <p key={s.label}>
          {s.label}: {s.full(s.valueOf(point))}
        </p>
      ))}
      {point.folded && (
        <ul className="mt-1 border-t border-line pt-1 text-text-dim">
          {point.folded.map((type) => (
            <li key={type.typeId}>
              {type.typeName}: {series.map((s) => s.compact(s.valueOf(type))).join(' / ')}
            </li>
          ))}
        </ul>
      )}
    </ChartTooltipShell>
  );
}

function stripCompressedPrefix(name: string, compressed: boolean): string {
  return compressed ? name.replace(/^Compressed /, '') : name;
}

const TICK_STYLE = { fontSize: '0.6875rem', fill: 'var(--color-text-dim)' } as const;

interface RatePanelProps<P> {
  title: string;
  basis: string;
  rows: P[];
  rowKey: (row: P) => string;
  columns: DataTableColumn<P>[];
  axisWidth: number;
  tickFormatter: (value: number) => string;
  tooltip: (props: TooltipContentProps) => ReactElement;
  bars: ReactNode;
}

function RatePanel<P>({
  title,
  basis,
  rows,
  rowKey,
  columns,
  axisWidth,
  tickFormatter,
  tooltip,
  bars,
}: RatePanelProps<P>) {
  return (
    <Panel padded>
      <Eyebrow className="mb-1">{title}</Eyebrow>
      <p className="mb-1 text-[0.6875rem] text-text-dim">{basis}</p>
      <div role="img" aria-label={title} className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            margin={{ top: 8, right: 8, left: COMPACT_ISK_Y_AXIS_MARGIN_LEFT, bottom: 0 }}
          >
            <CartesianGrid stroke="var(--color-line)" strokeDasharray="3 3" />
            <XAxis
              dataKey="date"
              tickFormatter={formatDateTick}
              stroke="var(--color-text-dim)"
              tick={TICK_STYLE}
            />
            <YAxis
              stroke="var(--color-text-dim)"
              tick={TICK_STYLE}
              width={scalePx(axisWidth)}
              tickFormatter={tickFormatter}
            />
            <Tooltip content={tooltip} />
            {bars}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="sr-only">
        <DataTable columns={columns} responsive="table" rows={rows} rowKey={rowKey} label={title} />
      </div>
    </Panel>
  );
}

interface ComparePanelProps<B, R> {
  title: string;
  bars: B[];
  rows: R[];
  rowKey: (row: R) => number;
  columns: DataTableColumn<R>[];
  height: number;
  marginRight: number;
  tickFormatter: (value: number) => string;
  tooltip: (props: TooltipContentProps) => ReactElement;
  series: ReactNode;
  legend?: boolean;
  note?: string | null;
}

function ComparePanel<B, R>({
  title,
  bars,
  rows,
  rowKey,
  columns,
  height,
  marginRight,
  tickFormatter,
  tooltip,
  series,
  legend,
  note,
}: ComparePanelProps<B, R>) {
  const compressed = useMiningTaxCompressedOre((state) => state.value);
  return (
    <Panel padded>
      <Eyebrow className="mb-1">{title}</Eyebrow>
      <div role="img" aria-label={title} className="w-full" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={bars}
            layout="vertical"
            margin={{ top: 8, right: marginRight, left: 0, bottom: 0 }}
          >
            <CartesianGrid stroke="var(--color-line)" strokeDasharray="3 3" />
            <XAxis
              type="number"
              stroke="var(--color-text-dim)"
              tick={TICK_STYLE}
              tickFormatter={tickFormatter}
            />
            <YAxis
              type="category"
              dataKey="typeName"
              stroke="var(--color-text-dim)"
              tick={TICK_STYLE}
              interval={0}
              tickFormatter={(name: string) => stripCompressedPrefix(name, compressed)}
              width={scalePx(120)}
            />
            <Tooltip content={tooltip} />
            {legend && <Legend wrapperStyle={{ fontSize: '0.6875rem' }} />}
            {series}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="sr-only">
        <DataTable columns={columns} responsive="table" rows={rows} rowKey={rowKey} label={title} />
      </div>
      {note && <p className="mt-1 text-[0.6875rem] text-text-dim">{note}</p>}
    </Panel>
  );
}

function MetricChartPair({
  metric,
  dailyRate,
  dailyVolume,
  dailyCount,
  typeComparison,
  typeVolumeComparison,
  typeCountComparison,
  showRefining: showRefiningSetting,
  valueSide,
}: MiningYieldChartsProps) {
  const { t } = useTranslation();
  const compressed = useMiningTaxCompressedOre((state) => state.value);
  const isIsk = metric === 'isk';
  const showRefining = isIsk && showRefiningSetting;
  const metricKind: MetricKind = metric === 'volume' ? 'volume' : 'count';

  const rateTitle = t(
    isIsk
      ? 'miningTax.overview.dayChartTitle'
      : metric === 'volume'
        ? 'miningTax.overview.dayChartTitleVolume'
        : 'miningTax.overview.dayChartTitleCount'
  );
  const compareTitle = t(
    isIsk
      ? showRefining
        ? 'miningTax.overview.compareChartTitle'
        : 'miningTax.overview.compareChartTitleRawOnly'
      : metric === 'volume'
        ? 'miningTax.overview.compareChartTitleVolume'
        : 'miningTax.overview.compareChartTitleCount'
  );
  const rateSpec = isIsk
    ? {
        ...ISK_RATE_SPEC,
        basisKey: showRefining
          ? 'miningTax.overview.dayChartBasis'
          : 'miningTax.overview.dayChartBasisOreOnly',
      }
    : metricRateSpec(metricKind);
  const totalLabel = t(
    metric === 'volume' ? 'miningTax.overview.volumeTotal' : 'miningTax.overview.countTotal'
  );

  const iskRateColumns = useMemo<DataTableColumn<DailyRatePoint>[]>(
    () => [
      {
        id: 'date',
        stickyStart: true,
        stickyStartOnPanel: true,
        header: t('miningTax.overview.dateColumn'),
        render: (point) => formatDateTick(point.date),
      },
      {
        id: 'iskValue',
        header: t('miningTax.overview.iskDay'),
        render: (point) => `${formatIsk(point.iskValue, 0)} ISK`,
      },
    ],
    [t]
  );
  const metricRateColumns = useMemo<DataTableColumn<DailyMetricPoint>[]>(
    () => [
      {
        id: 'date',
        stickyStart: true,
        stickyStartOnPanel: true,
        header: t('miningTax.overview.dateColumn'),
        render: (point) => formatDateTick(point.date),
      },
      {
        id: 'value',
        header: t(rateSpec.valueLabelKey),
        render: (point) => formatMetricFull(metricKind, point.value),
      },
    ],
    [t, rateSpec.valueLabelKey, metricKind]
  );
  const iskCompareColumns = useMemo<DataTableColumn<TypeComparisonPoint>[]>(
    () => [
      {
        id: 'type',
        stickyStart: true,
        stickyStartOnPanel: true,
        header: t('miningTax.overview.typeColumn'),
        render: (point) => point.typeName,
      },
      {
        id: 'rawValue',
        header: t('miningTax.overview.oreValue', { side: valueSide }),
        render: (point) => `${formatIsk(point.rawValue, 0)} ISK`,
      },
      ...(showRefining
        ? [
            {
              id: 'refineValue',
              header: t('miningTax.overview.refineValue'),
              render: (point: TypeComparisonPoint) => `${formatIsk(point.refineValue, 0)} ISK`,
            },
          ]
        : []),
    ],
    [t, showRefining, valueSide]
  );
  const metricCompareColumns = useMemo<DataTableColumn<ValueRanked>[]>(
    () => [
      {
        id: 'type',
        stickyStart: true,
        stickyStartOnPanel: true,
        header: t('miningTax.overview.typeColumn'),
        render: (point) => point.typeName,
      },
      {
        id: 'value',
        header: totalLabel,
        render: (point) => formatMetricFull(metricKind, point.value),
      },
    ],
    [t, totalLabel, metricKind]
  );

  const tooltip = (props: TooltipContentProps) => (
    <CompareTooltip {...props} metric={metric} showRefining={showRefining} valueSide={valueSide} />
  );
  const rateTooltip = (props: TooltipContentProps) => (
    <RateTooltip {...props} metric={metric} basisKey={rateSpec.basisKey} />
  );
  const otherLabel = (count: number) => t('miningTax.overview.otherTypes', { count });

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
      {isIsk ? (
        <RatePanel
          title={rateTitle}
          basis={t(rateSpec.basisKey)}
          rows={dailyRate}
          rowKey={(point) => point.date}
          columns={iskRateColumns}
          axisWidth={COMPACT_ISK_Y_AXIS_WIDTH}
          tickFormatter={formatIskCompact}
          tooltip={rateTooltip}
          bars={
            <Bar
              isAnimationActive={false}
              dataKey="iskValue"
              name={t(rateSpec.valueLabelKey)}
              fill="var(--color-accent)"
            />
          }
        />
      ) : (
        <RatePanel
          title={rateTitle}
          basis={t(rateSpec.basisKey)}
          rows={metric === 'volume' ? dailyVolume : dailyCount}
          rowKey={(point) => point.date}
          columns={metricRateColumns}
          axisWidth={COMPACT_COUNT_Y_AXIS_WIDTH}
          tickFormatter={formatCompactNumber}
          tooltip={rateTooltip}
          bars={
            <Bar
              isAnimationActive={false}
              dataKey="value"
              name={t(rateSpec.valueLabelKey)}
              fill="var(--color-accent)"
            />
          }
        />
      )}

      {isIsk ? (
        <IskComparePanel
          title={compareTitle}
          typeComparison={typeComparison}
          showRefining={showRefining}
          valueSide={valueSide}
          columns={iskCompareColumns}
          tooltip={tooltip}
          otherLabel={otherLabel}
          note={
            !showRefining || compressed
              ? t(
                  showRefining
                    ? 'miningTax.overview.assumesCompressedNote'
                    : compressed
                      ? 'miningTax.overview.refiningHiddenCompressedNote'
                      : 'miningTax.overview.refiningHiddenNote'
                )
              : null
          }
        />
      ) : (
        <MetricComparePanel
          title={compareTitle}
          metric={metricKind}
          typeComparison={metric === 'volume' ? typeVolumeComparison : typeCountComparison}
          columns={metricCompareColumns}
          tooltip={tooltip}
          otherLabel={otherLabel}
          totalLabel={totalLabel}
          note={compressed ? t('miningTax.overview.assumesCompressedNote') : null}
        />
      )}
    </div>
  );
}

interface CompareVariantProps<R> {
  title: string;
  columns: DataTableColumn<R>[];
  tooltip: (props: TooltipContentProps) => ReactElement;
  otherLabel: (count: number) => string;
  note: string | null;
}

function IskComparePanel({
  title,
  typeComparison,
  showRefining,
  valueSide,
  columns,
  tooltip,
  otherLabel,
  note,
}: CompareVariantProps<TypeComparisonPoint> & {
  typeComparison: TypeComparisonPoint[];
  showRefining: boolean;
  valueSide: string;
}) {
  const { t } = useTranslation();
  const { top, other } = topTypesWithOther(typeComparison, {
    limit: TOP_TYPE_LIMIT,
    by: showRefining ? 'both' : 'raw',
  });
  const bars: ComparisonBar[] = other
    ? [
        ...top,
        {
          typeId: -1,
          typeName: otherLabel(other.types.length),
          rawValue: other.rawValue,
          refineValue: other.refineValue,
          folded: other.types,
        },
      ]
    : top;
  return (
    <ComparePanel
      title={title}
      bars={bars}
      rows={typeComparison}
      rowKey={(point) => point.typeId}
      columns={columns}
      height={Math.max(256, bars.length * 24 + (showRefining ? 56 : 32))}
      marginRight={showRefining ? 16 : 56}
      tickFormatter={formatIskCompact}
      tooltip={tooltip}
      legend={showRefining}
      note={note}
      series={
        <>
          <Bar
            isAnimationActive={false}
            dataKey="rawValue"
            fill="var(--color-line-bright)"
            name={t('miningTax.overview.oreValue', { side: valueSide })}
          >
            {!showRefining && (
              <LabelList
                dataKey="rawValue"
                position="right"
                formatter={(value: unknown) => formatIskCompact(Number(value))}
                style={TICK_STYLE}
              />
            )}
          </Bar>
          {showRefining && (
            <Bar
              isAnimationActive={false}
              dataKey="refineValue"
              fill="var(--color-accent)"
              name={t('miningTax.overview.refineValue')}
            />
          )}
        </>
      }
    />
  );
}

function MetricComparePanel({
  title,
  metric,
  typeComparison,
  columns,
  tooltip,
  otherLabel,
  totalLabel,
  note,
}: CompareVariantProps<ValueRanked> & {
  metric: MetricKind;
  typeComparison: ValueRanked[];
  totalLabel: string;
}) {
  const { top, other } = topValuesWithOther(typeComparison, { limit: TOP_TYPE_LIMIT });
  const bars: MetricComparisonBar[] = other
    ? [
        ...top,
        {
          typeId: -1,
          typeName: otherLabel(other.types.length),
          value: other.value,
          folded: other.types,
        },
      ]
    : top;
  return (
    <ComparePanel
      title={title}
      bars={bars}
      rows={typeComparison}
      rowKey={(point) => point.typeId}
      columns={columns}
      height={Math.max(256, bars.length * 24 + 32)}
      marginRight={56}
      tickFormatter={formatCompactNumber}
      tooltip={tooltip}
      note={note}
      series={
        <Bar
          isAnimationActive={false}
          dataKey="value"
          fill="var(--color-line-bright)"
          name={totalLabel}
        >
          <LabelList
            dataKey="value"
            position="right"
            formatter={(value: unknown) => formatMetricCompact(metric, Number(value))}
            style={TICK_STYLE}
          />
        </Bar>
      }
    />
  );
}

export default function MiningYieldCharts(props: MiningYieldChartsProps) {
  return <MetricChartPair {...props} />;
}
