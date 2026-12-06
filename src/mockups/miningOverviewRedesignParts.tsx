import { useMemo, useState, type ReactNode } from 'react';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import {
  Button,
  Checkbox,
  ColumnPickerMenu,
  DataAgeBadge,
  DataTable,
  EmptyState,
  Field,
  Fields,
  IconButton,
  IskAmount,
  IskDelta,
  Modal,
  PageHeader,
  Panel,
  SegmentedControl,
  type DataTableColumn,
} from '@/components/ui';
import { popoverValueClassName } from '@/components/ui/controlStyles';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { textActionClassName } from '@/components/ui/textActionClassName';
import * as Icon from '@/components/ui/icons';
import { TableActionsMenu } from '@/components/ui/TableExport';
import { TableScroll } from '@/components/ui/TableScroll';
import { useTableExport } from '@/components/ui/useTableExport';
import type { RefineBasis } from '@/engine/market/appraisal';
import type { MiningYieldRange } from '@/engine/miningTax/yieldRange';
import { CharacterFilterControl } from '@/features/character/CharacterFilterControl';
import type { CharacterFilterValue } from '@/features/character/characterFilterValue';
import { HubMenu } from '@/features/market/HubMenu';
import { RefineBreakdownModal } from '@/features/market/RefineBreakdownModal';
import { RefineFigureButton } from '@/features/market/RefineFigureButton';
import { SecurityValue } from '@/features/assets/assetBrowserRows';
import MiningYieldCharts from '@/features/miningTax/MiningYieldCharts';
import { ChartMetricControl, RangeControl } from '@/features/miningTax/OverviewSettings';
import type { ChartMetric } from '@/features/miningTax/chartMetricPref';
import { RefiningSetupFields } from '@/features/refining/RefiningSetupFields';
import { useRefiningSetup } from '@/features/refining/useRefiningSetup';
import { PageSettingsButton } from '@/features/settings/PageSettingsModal';
import { cx } from '@/lib/cx';
import { formatCount } from '@/lib/formatCount';
import { useIsDesktop } from '@/lib/useIsDesktop';
import { useIsXlUp } from '@/lib/useIsXlUp';
import { NewComponent } from './NewComponent';
import {
  MINERAL_NAMES,
  PRICE_PERCENT,
  ROWS,
  TAX_RATE,
  rowFigures,
  typeComparison,
  type MockRow,
} from './miningOverviewRedesignFixtures';

const BASIS_OPTIONS: { value: RefineBasis; label: string }[] = [
  { value: 'buy', label: 'Buy' },
  { value: 'split', label: 'Split' },
  { value: 'sell', label: 'Sell' },
];

const BASIS_WORDS: Record<RefineBasis, string> = {
  buy: 'buy orders',
  split: 'split of buy and sell',
  sell: 'sell orders',
};

type PricesFrom = 'mined' | 'now';
type ColumnId =
  | 'character'
  | 'system'
  | 'ores'
  | 'units'
  | 'volume'
  | 'oreValue'
  | 'buy'
  | 'sell'
  | 'refined'
  | 'refineDelta';

const AVAILABLE: ColumnId[] = [
  'character',
  'system',
  'ores',
  'units',
  'volume',
  'oreValue',
  'buy',
  'sell',
  'refined',
  'refineDelta',
];
const DEFAULT_VISIBLE: ColumnId[] = [
  'character',
  'system',
  'ores',
  'volume',
  'oreValue',
  'refined',
  'refineDelta',
];
const RANGE_DATES = [
  '2026-11-29',
  '2026-11-30',
  '2026-12-01',
  '2026-12-02',
  '2026-12-03',
  '2026-12-04',
  '2026-12-05',
];
const FETCHED_AT = new Date('2026-12-05T09:40:00Z');

function ModeControls({
  range,
  basis,
  setBasis,
  metric,
  setMetric,
  fill = false,
}: {
  range?: [MiningYieldRange, (r: MiningYieldRange) => void];
  basis: RefineBasis;
  setBasis: (b: RefineBasis) => void;
  metric: ChartMetric;
  setMetric: (m: ChartMetric) => void;
  fill?: boolean;
}) {
  return (
    <>
      {range && <RangeControl value={range[0]} onChange={range[1]} fill={fill} />}
      <SegmentedControl
        label="Value on"
        options={BASIS_OPTIONS}
        value={basis}
        onChange={setBasis}
        fill={fill}
      />
      <ChartMetricControl value={metric} onChange={setMetric} fill={fill} />
    </>
  );
}

function SetupFields() {
  const refining = useRefiningSetup();
  const [pricesFrom, setPricesFrom] = useState<PricesFrom>('mined');
  const [showRefining, setShowRefining] = useState(true);
  return (
    <Fields variant="form">
      <Field label="Prices from" note="The price on the day it was mined, or the market now.">
        <SegmentedControl
          label="Prices from"
          uppercase={false}
          options={[
            { value: 'mined', label: 'Day mined' },
            { value: 'now', label: 'Now' },
          ]}
          value={pricesFrom}
          onChange={setPricesFrom}
        />
      </Field>
      <Field label="Refining">
        <label className={`${tappableRowClassName} flex items-center gap-2 text-sm`}>
          <Checkbox
            checked={showRefining}
            onChange={(event) => setShowRefining(event.currentTarget.checked)}
          />
          Show refined value
        </label>
      </Field>
      <RefiningSetupFields refining={refining} />
    </Fields>
  );
}

function HubReadout({ basis }: { basis: RefineBasis }) {
  return (
    <p className="text-xs text-text-dim">
      <span className={eyebrowClassName}>Priced at</span>{' '}
      <HubMenu
        area="mining"
        side={basis === 'sell' ? 'sell' : 'buy'}
        triggerClassName={cx(popoverValueClassName, 'inline-flex min-h-6 items-baseline')}
        triggerLabel={`Mining hub: Jita, ${PRICE_PERCENT}%`}
      >
        Jita · {PRICE_PERCENT}%
      </HubMenu>{' '}
      of {BASIS_WORDS[basis]} · price on the day mined
    </p>
  );
}

function StatCard({
  label,
  children,
  sub,
}: {
  label: string;
  children: ReactNode;
  sub?: ReactNode;
}) {
  return (
    <Panel>
      <p className={eyebrowClassName}>{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{children}</p>
      {sub && <p className="text-[0.6875rem] text-text-dim">{sub}</p>}
    </Panel>
  );
}

function DetailStub({
  row,
  onClose,
  onRefine,
}: {
  row: MockRow;
  onClose: () => void;
  onRefine: () => void;
}) {
  return (
    <Modal open onClose={onClose} title={`${row.date} · ${row.character} · ${row.system}`}>
      <NewComponent name="Refine breakdown link in the row detail">
        <p className="text-sm text-text-dim">
          Today&apos;s row detail (ores, units, minerals) stays as is. It gains a link to the refine
          breakdown, so a phone card has one tap target.
        </p>
        <button type="button" className={textActionClassName('mt-2 text-sm')} onClick={onRefine}>
          Refine breakdown
        </button>
      </NewComponent>
    </Modal>
  );
}

export interface ProposedMiningOverviewProps {
  initialRefineRow?: string;
  initialDetailRow?: string;
  empty?: boolean;
}

export function ProposedMiningOverview({
  initialRefineRow,
  initialDetailRow,
  empty = false,
}: ProposedMiningOverviewProps) {
  const isWide = useIsXlUp();
  const isMid = useIsDesktop();
  const [range, setRange] = useState<MiningYieldRange>('7d');
  const [metric, setMetric] = useState<ChartMetric>('isk');
  const [basis, setBasis] = useState<RefineBasis>('buy');
  const [scope, setScope] = useState<CharacterFilterValue>('all');
  const [visible, setVisible] = useState<ColumnId[]>(DEFAULT_VISIBLE);
  const [modalBasis, setModalBasis] = useState<RefineBasis>('buy');
  const [refineRowKey, setRefineRowKey] = useState<string | null>(initialRefineRow ?? null);
  const [detailRowKey, setDetailRowKey] = useState<string | null>(initialDetailRow ?? null);
  const rows = useMemo(() => (empty ? [] : ROWS), [empty]);
  const refineRow = rows.find((row) => row.key === refineRowKey) ?? null;
  const detailRow = rows.find((row) => row.key === detailRowKey) ?? null;

  const figures = useMemo(
    () => new Map(ROWS.map((row) => [row.key, rowFigures(row, basis)])),
    [basis]
  );
  const fig = (row: MockRow) => figures.get(row.key)!;
  const totals = useMemo(() => {
    let asIs = 0;
    let refined = 0;
    let m3 = 0;
    for (const row of rows) {
      asIs += figures.get(row.key)!.asIs;
      refined += figures.get(row.key)!.refined;
      m3 += row.m3;
    }
    return { asIs, refined, m3, best: Math.max(asIs, refined) };
  }, [figures, rows]);
  const basisLabel = BASIS_OPTIONS.find((o) => o.value === basis)!.label.toLowerCase();

  function openRefine(row: MockRow) {
    setModalBasis(basis);
    setDetailRowKey(null);
    setRefineRowKey(row.key);
  }

  const columnsById: Record<ColumnId, DataTableColumn<MockRow>> = {
    character: {
      id: 'character',
      header: 'Character',
      render: (row) => row.character,
      sortValue: (row) => row.character,
    },
    system: {
      id: 'system',
      header: 'System',
      render: (row) => (
        <span className="inline-flex gap-1.5">
          <span>{row.system}</span>
          <SecurityValue security={row.security} />
        </span>
      ),
      sortValue: (row) => row.system,
    },
    ores: {
      id: 'ores',
      header: 'Ores',
      phoneHidden: true,
      render: (row) => <span className="text-text-dim">{row.ores}</span>,
      sortValue: (row) => row.ores,
    },
    units: {
      id: 'units',
      header: 'Units',
      align: 'right',
      className: 'tabular-nums',
      render: (row) => formatCount(row.units),
      sortValue: (row) => row.units,
    },
    volume: {
      id: 'volume',
      header: 'm³',
      align: 'right',
      className: 'whitespace-nowrap tabular-nums',
      render: (row) => formatCount(Math.round(row.m3)),
      sortValue: (row) => row.m3,
      stackAffix: { after: ' m³' },
    },
    oreValue: {
      id: 'oreValue',
      header: `Ore value (${basisLabel})`,
      align: 'right',
      className: 'whitespace-nowrap',
      render: (row) => <IskAmount value={fig(row).asIs} decimals={0} />,
      sortValue: (row) => fig(row).asIs,
      stackAffix: { before: 'Ore ' },
    },
    buy: {
      id: 'buy',
      header: 'Buy value',
      align: 'right',
      className: 'whitespace-nowrap',
      render: (row) => <IskAmount value={fig(row).buy} decimals={0} />,
      sortValue: (row) => fig(row).buy,
      stackAffix: { before: 'Buy ' },
    },
    sell: {
      id: 'sell',
      header: 'Sell value',
      align: 'right',
      className: 'whitespace-nowrap',
      render: (row) => <IskAmount value={fig(row).sell} decimals={0} />,
      sortValue: (row) => fig(row).sell,
      stackAffix: { before: 'Sell ' },
    },
    refined: {
      id: 'refined',
      header: 'Refined value',
      align: 'right',
      className: 'whitespace-nowrap',
      render: (row) =>
        isMid ? (
          <RefineFigureButton name={`${row.date} ${row.character}`} onOpen={() => openRefine(row)}>
            <IskAmount value={fig(row).refined} decimals={0} />
          </RefineFigureButton>
        ) : (
          <IskAmount value={fig(row).refined} decimals={0} />
        ),
      sortValue: (row) => fig(row).refined,
      stackAffix: { before: 'Refined ' },
    },
    refineDelta: {
      id: 'refineDelta',
      header: 'Refine +/−',
      headerTooltip: 'Refined value minus ore value. Positive: refining pays more.',
      align: 'right',
      className: 'whitespace-nowrap tabular-nums',
      render: (row) => <IskDelta amount={fig(row).refined - fig(row).asIs} decimals={0} />,
      sortValue: (row) => fig(row).refined - fig(row).asIs,
      cardCorner: true,
    },
  };

  const columns: DataTableColumn<MockRow>[] = [
    {
      id: 'date',
      header: 'Date',
      render: (row) => row.date,
      cellClassName: () => 'text-accent',
      sortValue: (row) => row.date,
      primary: true,
    },
    ...AVAILABLE.filter((id) => visible.includes(id)).map((id) => columnsById[id]),
  ];

  const tableExport = useTableExport({
    surface: 'mining-overview',
    rows,
    columns: [
      { header: 'Date', value: (row: MockRow) => row.date },
      { header: 'Ore value', value: (row: MockRow) => fig(row).asIs },
    ],
  });

  const headerActions = (
    <>
      {isWide ? (
        <ModeControls
          range={[range, setRange]}
          basis={basis}
          setBasis={setBasis}
          metric={metric}
          setMetric={setMetric}
        />
      ) : (
        isMid && <RangeControl value={range} onChange={setRange} />
      )}
      <IconButton icon={<Icon.Refresh />} label="Refresh" onClick={() => {}} />
      <PageSettingsButton pageName="Mining" section="miningTax">
        <div className="space-y-4">
          {!isWide && (
            <div className="space-y-2">
              <ModeControls
                range={isMid ? undefined : [range, setRange]}
                basis={basis}
                setBasis={setBasis}
                metric={metric}
                setMetric={setMetric}
                fill
              />
            </div>
          )}
          <SetupFields />
        </div>
      </PageSettingsButton>
    </>
  );

  return (
    <div className="mx-auto max-w-page space-y-4 px-4 py-4">
      <PageHeader
        title="Mining"
        meta={<DataAgeBadge date={FETCHED_AT} />}
        scope={
          <CharacterFilterControl
            activeCharacterId={null}
            value={scope}
            onChange={setScope}
            characterCount={2}
          />
        }
        actions={headerActions}
      />
      <HubReadout basis={basis} />
      {empty ? (
        <EmptyState
          title="Nothing mined in the last 7 days"
          hint="Your mining ledger has days before this. ESI keeps 30 days of ledger history."
          action={
            <Button variant="primary" onClick={() => setRange('30d')}>
              Show 30 days
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard
              label={`Ore value (${basisLabel})`}
              sub={
                <>
                  Refined <IskAmount value={totals.refined} decimals={0} /> · refining{' '}
                  <IskDelta amount={totals.refined - totals.asIs} decimals={0} />
                </>
              }
            >
              <IskAmount value={totals.asIs} decimals={0} />
            </StatCard>
            <StatCard label="ISK / day" sub="Best of ore or refined, per mined day">
              <IskAmount value={totals.best / 4} decimals={0} />
            </StatCard>
            <StatCard label="Volume">{formatCount(Math.round(totals.m3))} m³</StatCard>
            <StatCard label="Days mined" sub="2026-12-02 – 2026-12-05">
              4 of 7
            </StatCard>
          </div>
          <MiningYieldCharts
            metric={metric}
            dailyRate={RANGE_DATES.map((date) => ({
              date,
              iskValue: rows
                .filter((r) => r.date === date)
                .reduce((sum, r) => sum + Math.max(fig(r).asIs, fig(r).refined), 0),
            }))}
            dailyVolume={[]}
            dailyCount={[]}
            typeComparison={typeComparison(basis)}
            typeVolumeComparison={[]}
            typeCountComparison={[]}
            valueSide={basis}
            showRefining
          />
          <Panel
            padded={false}
            actions={
              <>
                <ColumnPickerMenu
                  size="sm"
                  available={AVAILABLE}
                  visible={visible}
                  columnsById={columnsById}
                  onToggle={(id) =>
                    setVisible((now) =>
                      now.includes(id) ? now.filter((v) => v !== id) : [...now, id]
                    )
                  }
                  onReset={() => setVisible(DEFAULT_VISIBLE)}
                  buttonLabel="Columns"
                  menuTitle="Show columns"
                  resetLabel="Reset columns"
                />
                <TableActionsMenu name="Mining overview" tableExport={tableExport} />
              </>
            }
          >
            <TableScroll>
              <DataTable
                {...tableExport.tableProps}
                columns={columns}
                rows={rows}
                rowKey={(row) => row.key}
                label="Mining overview"
                stackLayout="dense"
                onRowClick={(row) => setDetailRowKey(row.key)}
              />
            </TableScroll>
          </Panel>
        </>
      )}
      {detailRow && (
        <DetailStub
          row={detailRow}
          onClose={() => setDetailRowKey(null)}
          onRefine={() => openRefine(detailRow)}
        />
      )}
      {refineRow && (
        <RefineBreakdownModal
          open
          onClose={() => setRefineRowKey(null)}
          appraisal={refineRow.appraisal}
          pricePercent={PRICE_PERCENT}
          hubName="Jita"
          setup={{ yieldRate: 0.5, taxRate: TAX_RATE }}
          mineralNames={MINERAL_NAMES}
          initialTypeId={null}
          basis={modalBasis}
          onBasisChange={setModalBasis}
        />
      )}
    </div>
  );
}
