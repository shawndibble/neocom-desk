import { useMemo, useState } from 'react';
import {
  Checkbox,
  DataTable,
  Field,
  Fields,
  IconButton,
  IskAmount,
  PageHeader,
  Panel,
  SegmentedControl,
  type DataTableColumn,
} from '@/components/ui';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import * as Icon from '@/components/ui/icons';
import { TableScroll } from '@/components/ui/TableScroll';
import type { RefineBasis } from '@/engine/market/appraisal';
import type { MiningYieldRange } from '@/engine/miningTax/yieldRange';
import { HubField } from '@/features/market/HubMenu';
import { RefineBreakdownModal } from '@/features/market/RefineBreakdownModal';
import { RefineFigureButton } from '@/features/market/RefineFigureButton';
import { SecurityValue } from '@/features/assets/assetBrowserRows';
import MiningYieldCharts from '@/features/miningTax/MiningYieldCharts';
import { ChartMetricControl, RangeControl } from '@/features/miningTax/OverviewSettings';
import type { ChartMetric } from '@/features/miningTax/chartMetricPref';
import { RefiningSetupFields } from '@/features/refining/RefiningSetupFields';
import { useRefiningSetup } from '@/features/refining/useRefiningSetup';
import { PageSettingsButton } from '@/features/settings/PageSettingsModal';
import { formatCount } from '@/lib/formatCount';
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

type PricesFrom = 'mined' | 'now';

function winnerClass(won: boolean): string | undefined {
  return won ? 'text-isk-pos' : undefined;
}

function MiningSettingsBody() {
  const refining = useRefiningSetup();
  const [pricesFrom, setPricesFrom] = useState<PricesFrom>('mined');
  const [showRefining, setShowRefining] = useState(true);
  return (
    <div className="space-y-4">
      <Fields variant="form">
        <Field
          label="Trade hub"
          note="The Mining page hub. Survey and the mining widget use it too."
        >
          <HubField area="mining" side="buy" label="Trade hub" />
        </Field>
        <Field label="Prices from" note="The day's closing price, or the market right now.">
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
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={showRefining}
              onChange={(event) => setShowRefining(event.currentTarget.checked)}
            />
            Show refined value
          </label>
        </Field>
        <RefiningSetupFields refining={refining} />
      </Fields>
    </div>
  );
}

export function ProposedMiningOverview({ initialRefineRow }: { initialRefineRow?: string }) {
  const [range, setRange] = useState<MiningYieldRange>('7d');
  const [metric, setMetric] = useState<ChartMetric>('isk');
  const [basis, setBasis] = useState<RefineBasis>('buy');
  const [modalBasis, setModalBasis] = useState<RefineBasis>('buy');
  const [refineRowKey, setRefineRowKey] = useState<string | null>(initialRefineRow ?? null);
  const refineRow = ROWS.find((row) => row.key === refineRowKey) ?? null;

  const figures = useMemo(
    () => new Map(ROWS.map((row) => [row.key, rowFigures(row, basis)])),
    [basis]
  );
  const totals = useMemo(() => {
    let asIs = 0;
    let refined = 0;
    let m3 = 0;
    for (const row of ROWS) {
      const f = figures.get(row.key)!;
      asIs += f.asIs;
      refined += f.refined;
      m3 += row.m3;
    }
    return { asIs, refined, m3 };
  }, [figures]);
  const refineWins = totals.refined > totals.asIs;
  const basisLabel = BASIS_OPTIONS.find((o) => o.value === basis)!.label.toLowerCase();

  const fig = (row: MockRow) => figures.get(row.key)!;
  const columns: DataTableColumn<MockRow>[] = [
    {
      id: 'date',
      header: 'Date',
      render: (row) => row.date,
      cellClassName: () => 'text-accent',
      sortValue: (row) => row.date,
      primary: true,
    },
    {
      id: 'character',
      header: 'Character',
      render: (row) => row.character,
      sortValue: (row) => row.character,
    },
    {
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
    {
      id: 'ores',
      header: 'Ores',
      phoneHidden: true,
      render: (row) => <span className="text-text-dim">{row.ores}</span>,
      sortValue: (row) => row.ores,
    },
    {
      id: 'volume',
      header: 'm³',
      align: 'right',
      className: 'whitespace-nowrap tabular-nums',
      render: (row) => formatCount(Math.round(row.m3)),
      sortValue: (row) => row.m3,
    },
    {
      id: 'buy',
      header: 'Buy value',
      align: 'right',
      className: 'whitespace-nowrap',
      render: (row) => (
        <IskAmount
          value={fig(row).buy}
          decimals={0}
          className={winnerClass(basis === 'buy' && fig(row).winner === 'raw')}
        />
      ),
      sortValue: (row) => fig(row).buy,
    },
    {
      id: 'sell',
      header: 'Sell value',
      align: 'right',
      className: 'whitespace-nowrap',
      render: (row) => (
        <IskAmount
          value={fig(row).sell}
          decimals={0}
          className={winnerClass(basis === 'sell' && fig(row).winner === 'raw')}
        />
      ),
      sortValue: (row) => fig(row).sell,
    },
    {
      id: 'refined',
      header: 'Refined value',
      align: 'right',
      className: 'whitespace-nowrap',
      render: (row) => (
        <RefineFigureButton
          name={`${row.date} ${row.character}`}
          onOpen={() => {
            setModalBasis(basis);
            setRefineRowKey(row.key);
          }}
        >
          <IskAmount
            value={fig(row).refined}
            decimals={0}
            className={winnerClass(fig(row).winner === 'refined')}
          />
        </RefineFigureButton>
      ),
      sortValue: (row) => fig(row).refined,
      cardCorner: true,
    },
  ];

  return (
    <div className="mx-auto max-w-page space-y-4 px-4 py-4">
      <PageHeader
        title="Mining"
        actions={
          <>
            <RangeControl value={range} onChange={setRange} />
            <NewComponent name="Value on (Buy · Split · Sell)">
              <SegmentedControl
                label="Value on"
                options={BASIS_OPTIONS}
                value={basis}
                onChange={setBasis}
              />
            </NewComponent>
            <ChartMetricControl value={metric} onChange={setMetric} />
            <IconButton icon={<Icon.Refresh />} label="Refresh" onClick={() => {}} />
            <PageSettingsButton pageName="Mining" section="miningTax">
              <MiningSettingsBody />
            </PageSettingsButton>
          </>
        }
      />
      <p className="text-xs text-text-dim">
        Jita IV - Moon 4 · {PRICE_PERCENT}% of {basisLabel} · prices from the day mined
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Panel>
          <p className={eyebrowClassName}>Value as ore ({basisLabel})</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            <IskAmount value={totals.asIs} decimals={0} className={winnerClass(!refineWins)} />
          </p>
          <p className="text-[0.6875rem] text-text-dim">Selling the ore as mined</p>
        </Panel>
        <Panel>
          <p className={eyebrowClassName}>Refined ({basisLabel})</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            <IskAmount value={totals.refined} decimals={0} className={winnerClass(refineWins)} />
          </p>
          <p className="text-[0.6875rem] text-text-dim">
            {refineWins ? 'Refining is the better deal' : 'Selling as ore is the better deal'}
          </p>
        </Panel>
        <Panel>
          <p className={eyebrowClassName}>Volume</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {formatCount(Math.round(totals.m3))} m³
          </p>
        </Panel>
        <Panel>
          <p className={eyebrowClassName}>Days mined</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">4 of 7</p>
          <p className="text-[0.6875rem] text-text-dim">2026-12-02 – 2026-12-05</p>
        </Panel>
      </div>
      <MiningYieldCharts
        metric={metric}
        dailyRate={[
          '2026-11-29',
          '2026-11-30',
          '2026-12-01',
          '2026-12-02',
          '2026-12-03',
          '2026-12-04',
          '2026-12-05',
        ].map((date) => ({
          date,
          iskValue: ROWS.filter((r) => r.date === date).reduce(
            (sum, r) => sum + figures.get(r.key)!.asIs,
            0
          ),
        }))}
        dailyVolume={[]}
        dailyCount={[]}
        typeComparison={typeComparison(basis)}
        typeVolumeComparison={[]}
        typeCountComparison={[]}
        showRefining
      />
      <Panel padded={false}>
        <TableScroll>
          <DataTable
            columns={columns}
            rows={ROWS}
            rowKey={(row) => row.key}
            label="Mining overview"
            stackLayout="dense"
            onRowClick={() => {}}
          />
        </TableScroll>
      </Panel>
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
