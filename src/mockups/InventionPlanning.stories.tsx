import { useState, type ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  Button,
  Checkbox,
  DataTable,
  Eyebrow,
  FilterChip,
  IskAmount,
  IskFigureGroup,
  Modal,
  PageHeader,
  Panel,
  ProgressBar,
  SearchInput,
  SegmentedControl,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SlideOver,
  StatChip,
  StatChips,
  Tabs,
  ValueList,
  ValueRow,
  entityLinkClassName,
  textActionClassName,
  type DataTableColumn,
} from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { HintText } from '@/components/ui/HintText';
import { Pill } from '@/components/ui/Pill';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import type { BuildPlanRecord } from '@/db';
import { db } from '@/db';
import { ESI_REGISTRY } from '@/esi/registry';
import { FACILITY_PRESETS } from '@/engine/industry/types';
import { PlanBuildLocationFields } from '@/features/industry/PlanBuildLocationFields';
import { PlanPricingFields } from '@/features/industry/PlanPricingFields';
import type { PlanPatch } from '@/features/industry/planPatch';
import { SourcingInput } from '@/features/industry/SourcingInput';
import { DEFAULT_TRADE_HUB } from '@/market/hubs';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { NewComponent } from './NewComponent';

const DATACORES = 1.6e6;
const JOB_FEES = 0.35e6;
const BASE_CHANCE = 0.364;
const ASK_PER_RUN_BY_ME: Record<number, number> = {
  0: 2.3e6,
  1: 2.6e6,
  2: 3.0e6,
  3: 3.5e6,
  4: 3.9e6,
  5: 4.1e6,
};
const BUILD_DELTA_BY_ME: Record<number, number> = {
  0: 2.4e6,
  1: 1.2e6,
  2: 0,
  3: -1.2e6,
  4: -2.4e6,
  5: -3.6e6,
};

interface Decryptor {
  id: string;
  name: string;
  multiplier: number;
  runs: number;
  me: number;
  te: number;
  price: number;
}

const DECRYPTORS: Decryptor[] = [
  { id: 'none', name: 'No decryptor', multiplier: 1, runs: 1, me: 2, te: 4, price: 0 },
  { id: 'accelerant', name: 'Accelerant', multiplier: 1.2, runs: 2, me: 4, te: 14, price: 0.9e6 },
  { id: 'attainment', name: 'Attainment', multiplier: 1.8, runs: 5, me: 1, te: 8, price: 1.2e6 },
  {
    id: 'augmentation',
    name: 'Augmentation',
    multiplier: 0.6,
    runs: 10,
    me: 0,
    te: 6,
    price: 0.6e6,
  },
  {
    id: 'optAttainment',
    name: 'Optimized Attainment',
    multiplier: 1.9,
    runs: 3,
    me: 3,
    te: 2,
    price: 3.5e6,
  },
  {
    id: 'optAugmentation',
    name: 'Optimized Augmentation',
    multiplier: 0.9,
    runs: 8,
    me: 4,
    te: 4,
    price: 4e6,
  },
  { id: 'parity', name: 'Parity', multiplier: 1.5, runs: 4, me: 3, te: 2, price: 1.5e6 },
  { id: 'process', name: 'Process', multiplier: 1.1, runs: 1, me: 5, te: 10, price: 0.5e6 },
  { id: 'symmetry', name: 'Symmetry', multiplier: 1, runs: 3, me: 3, te: 12, price: 0.6e6 },
];

const chanceOf = (d: Decryptor) => Math.min(1, BASE_CHANCE * d.multiplier);
const attemptCost = (d: Decryptor) => DATACORES + JOB_FEES + d.price;
const costPerCopy = (d: Decryptor) => attemptCost(d) / chanceOf(d);
const costPerRun = (d: Decryptor) => costPerCopy(d) / d.runs;
const buildCostPerRun = (d: Decryptor) => costPerRun(d) + (BUILD_DELTA_BY_ME[d.me] ?? 0);
const saleMarginPerRun = (d: Decryptor) => (ASK_PER_RUN_BY_ME[d.me] ?? 0) - costPerRun(d);

type Basis = 'build' | 'sell';

const ranked = (basis: Basis) =>
  [...DECRYPTORS].sort((a, b) =>
    basis === 'build'
      ? buildCostPerRun(a) - buildCostPerRun(b)
      : saleMarginPerRun(b) - saleMarginPerRun(a)
  );

const PICKED = ranked('build')[0]!;

interface Inventor {
  name: string;
  chance: number;
  free: number;
  max: number;
  attempts: number;
  note?: string;
}

const INVENTORS: Inventor[] = [
  {
    name: 'Aria Vey',
    chance: 0.328,
    free: 3,
    max: 9,
    attempts: 3,
    note: 'Also runs the copy job · Starship Eng. IV, V adds 0.9%',
  },
  { name: 'Kira Tal', chance: 0.341, free: 2, max: 5, attempts: 2 },
];

const ATTEMPTS = INVENTORS.reduce((s, i) => s + i.attempts, 0);
const SURE = 1 - INVENTORS.reduce((miss, i) => miss * (1 - i.chance) ** i.attempts, 1);
const EXPECTED_COPIES = INVENTORS.reduce((s, i) => s + i.attempts * i.chance, 0);

function pct(n: number, digits = 0): string {
  return `${(n * 100).toFixed(digits)}%`;
}

const Isk = ({ value }: { value: number }) => <IskAmount value={value} />;

function NumberBox({
  label,
  value,
  widthClassName = 'w-14',
}: {
  label: string;
  value: number;
  widthClassName?: string;
}) {
  const [v, setV] = useState<number | undefined>(value);
  return (
    <label className="flex items-center gap-2 text-xs text-text-dim">
      {label}
      <SourcingInput
        value={v}
        label={label}
        inputMode="numeric"
        widthClassName={widthClassName}
        size="sm"
        parse={(raw) => (raw.trim() === '' ? undefined : Math.max(0, Math.round(Number(raw))))}
        onCommit={setV}
      />
    </label>
  );
}

function SignedIsk({ value }: { value: number }) {
  return (
    <span className={value >= 0 ? 'text-isk-pos' : 'text-isk-neg'}>
      {value >= 0 ? '+' : '−'}
      <Isk value={Math.abs(value)} />
    </span>
  );
}

const SETUP_FACTS: [string, string][] = [
  ['Copy from', 'Vexor Blueprint · original · Aria Vey'],
  ['Invent at', 'K2-18 R&D · Raitaru · Badivefi (0.4)'],
  ['Prices', 'Jita · Buy now at 100%'],
];

function InventionHero({ onEditSetup }: { onEditSetup: () => void }) {
  return (
    <>
      <PageHeader
        title="Ishtar Blueprint copy"
        meta={<span className="text-xs text-text-dim">Invention Plan</span>}
      />
      <NewComponent name="InventionPlanHero">
        <Panel title={`1 copy · ${PICKED.runs} runs · ME ${PICKED.me} / TE ${PICKED.te}`}>
          <IskFigureGroup>
            <StatChips>
              <StatChip
                label="Cost per copy"
                value={
                  <HintText content="Expected: one attempt’s cost divided by the chance. Luck moves the real cost either way; Invention Runs below records what it really cost.">
                    <span>
                      <Isk value={costPerCopy(PICKED)} />
                    </span>
                  </HintText>
                }
                emphasis
              />
              <StatChip label="Per run" value={<Isk value={costPerRun(PICKED)} />} />
              <StatChip
                label="Buy instead"
                value={
                  <span>
                    from <Isk value={31.5e6} />
                  </span>
                }
              />
              <StatChip
                label="Sell value"
                value={
                  <span>
                    ~<Isk value={30e6} />
                  </span>
                }
              />
              <StatChip label="Time" value="1d 8h" />
            </StatChips>
          </IskFigureGroup>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
            <NumberBox label="Copies wanted" value={1} />
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <NumberBox label="Attempts" value={ATTEMPTS} />
              <span className="text-xs">
                <b className="text-success">{pct(SURE)}</b>
                <span className="text-text-dim">
                  {' '}
                  to get 1+ · expect {EXPECTED_COPIES.toFixed(1)}
                </span>
              </span>
            </span>
          </div>
          <div className="-mx-4 -mb-4 mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line bg-bg/40 px-4 py-2 text-xs">
            <dl className="flex min-w-0 flex-wrap gap-x-4 gap-y-1">
              {SETUP_FACTS.map(([label, value]) => (
                <div key={label} className="flex min-w-0 items-baseline gap-1.5">
                  <dt className="text-text-dim">{label}</dt>
                  <dd className="text-text">{value}</dd>
                </div>
              ))}
              <div className="flex min-w-0 items-baseline gap-1.5">
                <dt className="text-text-dim">Feeds</dt>
                <dd>
                  <a href="#build" className={entityLinkClassName()}>
                    Ishtar ×10
                  </a>{' '}
                  <span className="text-text-dim">(8 of its 10 runs)</span>
                </dd>
              </div>
            </dl>
            <button
              type="button"
              className={textActionClassName('ml-auto shrink-0')}
              aria-haspopup="dialog"
              onClick={onEditSetup}
            >
              Edit setup
            </button>
          </div>
        </Panel>
      </NewComponent>
    </>
  );
}

interface InputRow {
  name: string;
  need: number;
  owned: number;
  unit: number;
  override?: number;
  job?: boolean;
}

const INPUTS: InputRow[] = [
  { name: 'Datacore - Mechanical Engineering', need: 40, owned: 34, unit: 80e3, override: 65e3 },
  { name: 'Datacore - Gallentean Starship Engineering', need: 40, owned: 0, unit: 120e3 },
  { name: 'Optimized Augmentation Decryptor', need: 5, owned: 0, unit: 4e6 },
  {
    name: 'Copy job · Vexor Blueprint, 5 copies × 1 run',
    need: 1,
    owned: 0,
    unit: 240e3,
    job: true,
  },
  { name: 'Invention jobs', need: 5, owned: 0, unit: 302e3, job: true },
];

function InputsPanel() {
  const columns: DataTableColumn<InputRow>[] = [
    { id: 'name', header: 'Input', primary: true, render: (r) => r.name },
    { id: 'need', header: 'Need', align: 'right', render: (r) => r.need.toLocaleString('en') },
    {
      id: 'have',
      header: 'Have',
      align: 'right',
      headerTooltip: 'Filled from your assets; type to change it.',
      render: (r) =>
        r.job ? null : (
          <SourcingInput
            value={r.owned}
            label={`Have ${r.name}`}
            inputMode="numeric"
            widthClassName="w-16"
            size="sm"
            parse={(raw) => Math.max(0, Math.round(Number(raw)))}
            onCommit={() => {}}
          />
        ),
    },
    {
      id: 'buy',
      header: 'To buy',
      align: 'right',
      render: (r) =>
        r.job ? '' : r.need - r.owned <= 0 ? '—' : (r.need - r.owned).toLocaleString('en'),
    },
    {
      id: 'price',
      header: 'Price',
      align: 'right',
      headerTooltip: 'Jita buy price; type your own to override it. Job fees come from the setup.',
      render: (r) =>
        r.job ? (
          <span className="text-text-dim">
            <Isk value={r.unit} />
          </span>
        ) : (
          <SourcingInput
            value={r.override}
            label={`Price for ${r.name}`}
            placeholder={Math.round(r.unit).toLocaleString('en')}
            inputMode="decimal"
            widthClassName="w-24"
            size="sm"
            parse={(raw) => Number(raw.replace(/[^0-9.]/g, '')) || undefined}
            onCommit={() => {}}
          />
        ),
    },
    {
      id: 'cost',
      header: 'Cost',
      align: 'right',
      render: (r) => (
        <Isk
          value={r.job ? r.need * r.unit : Math.max(0, r.need - r.owned) * (r.override ?? r.unit)}
        />
      ),
    },
  ];
  return (
    <Panel
      title="Inputs · 5 attempts"
      padded={false}
      actions={
        <Button size="sm" variant="ghost">
          Copy shopping list
        </Button>
      }
    >
      <IskFigureGroup>
        <DataTable
          label="Inputs"
          columns={columns}
          rows={INPUTS}
          rowKey={(r) => r.name}
          density="compact"
          stackLayout="dense"
          groupBy={{
            key: (r) => (r.job ? 'jobs' : 'items'),
            renderHeader: (rows) => (rows[0]?.job ? 'Job fees' : 'Materials'),
            defaultExpanded: () => true,
            allWidths: true,
          }}
        />
      </IskFigureGroup>
    </Panel>
  );
}

function CostsPanel() {
  return (
    <Panel title="Costs">
      <IskFigureGroup>
        <ValueList>
          <ValueRow label="Per attempt" value={<Isk value={attemptCost(PICKED)} />} />
          <ValueRow label="5 attempts" value={<Isk value={5 * attemptCost(PICKED)} />} />
          <ValueRow label={`Chance per attempt`} value={`${pct(0.328, 1)} – ${pct(0.341, 1)}`} />
          <ValueRow label="Expected per copy" value={<Isk value={costPerCopy(PICKED)} />} />
          <ValueRow
            label="If 1 copy comes out"
            value={<Isk value={5 * attemptCost(PICKED)} />}
            note="If 2 come out, 14.9M each"
          />
        </ValueList>
      </IskFigureGroup>
    </Panel>
  );
}

const PICK_TAG_CLASS = `justify-center ${tappableRowClassName}`;

function DecryptorPanel({ initialPicked = null }: { initialPicked?: string | null }) {
  const [basis, setBasis] = useState<Basis>('build');
  const [picked, setPicked] = useState<string | null>(initialPicked);
  const rows = ranked(basis);
  const autoId = rows[0]!.id;
  const using = picked ?? autoId;
  const columns: DataTableColumn<Decryptor>[] = [
    {
      id: 'name',
      header: 'Decryptor',
      primary: true,
      stickyStart: true,
      render: (d) => d.name,
    },
    { id: 'chance', header: 'Chance', align: 'right', render: (d) => pct(chanceOf(d), 1) },
    { id: 'runs', header: 'Runs', align: 'right', render: (d) => d.runs },
    {
      id: 'mete',
      header: 'ME / TE',
      align: 'right',
      phoneHidden: true,
      render: (d) => `${d.me} / ${d.te}`,
    },
    {
      id: 'copy',
      header: 'Cost / copy',
      align: 'right',
      phoneHidden: true,
      render: (d) => <Isk value={costPerCopy(d)} />,
    },
    {
      id: 'run',
      header: 'Cost / run',
      align: 'right',
      phoneHidden: true,
      render: (d) => <Isk value={costPerRun(d)} />,
    },
    basis === 'build'
      ? {
          id: 'build',
          header: 'Build cost / run',
          align: 'right',
          headerTooltip:
            'Cost per run plus what the copy’s ME saves or adds on the Ishtar’s materials.',
          render: (d) => <Isk value={buildCostPerRun(d)} />,
        }
      : {
          id: 'margin',
          header: 'Margin / run',
          align: 'right',
          headerTooltip: 'Contract asks per run for copies with this ME, less the cost per run.',
          render: (d) => <SignedIsk value={saleMarginPerRun(d)} />,
        },
    {
      id: 'pick',
      header: 'Pick',
      align: 'right',
      phoneHidden: true,
      render: (d) =>
        d.id === using ? (
          <Pill tone="accent" className={PICK_TAG_CLASS}>
            Using
          </Pill>
        ) : (
          <span className="inline-flex items-center justify-end gap-1.5">
            {d.id === autoId && (
              <Pill tone="accent" outlined className={PICK_TAG_CLASS}>
                Auto
              </Pill>
            )}
            {d.id !== autoId && (
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Use ${d.name}`}
                onClick={() => setPicked(d.id)}
              >
                Use
              </Button>
            )}
          </span>
        ),
    },
  ];
  return (
    <Panel
      title="Decryptor"
      padded={false}
      actions={
        <SegmentedControl
          label="Rank for"
          size="sm"
          options={[
            { value: 'build', label: 'Building' },
            { value: 'sell', label: 'Selling' },
          ]}
          value={basis}
          onChange={setBasis}
        />
      }
    >
      <IskFigureGroup>
        <DataTable
          label="Decryptors"
          columns={columns}
          rows={rows}
          rowKey={(d) => d.id}
          selectedRowKey={using}
          onRowClick={(d) => setPicked(d.id === autoId ? null : d.id)}
          density="compact"
          responsive="table"
        />
      </IskFigureGroup>
      {picked && (
        <p className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line px-4 py-2 text-xs text-text-dim">
          <span>
            You picked {DECRYPTORS.find((d) => d.id === picked)?.name} · Auto would use{' '}
            {DECRYPTORS.find((d) => d.id === autoId)?.name}
          </span>
          <button type="button" className={textActionClassName()} onClick={() => setPicked(null)}>
            Back to Auto
          </button>
        </p>
      )}
    </Panel>
  );
}

function InventorsPanel() {
  const columns: DataTableColumn<Inventor>[] = [
    {
      id: 'name',
      header: 'Inventor',
      primary: true,
      render: (i) => (
        <span>
          {i.name}
          {i.note && <span className="block text-[0.6875rem] text-text-dim">{i.note}</span>}
        </span>
      ),
    },
    { id: 'chance', header: 'Chance', align: 'right', render: (i) => pct(i.chance, 1) },
    {
      id: 'slots',
      header: 'Science slots',
      align: 'right',
      render: (i) => `${i.free} free of ${i.max}`,
    },
    {
      id: 'attempts',
      header: 'Attempts',
      align: 'right',
      render: (i) => (
        <SourcingInput
          value={i.attempts}
          label={`Attempts for ${i.name}`}
          inputMode="numeric"
          widthClassName="w-12"
          size="sm"
          parse={(raw) => Math.max(0, Math.round(Number(raw)))}
          onCommit={() => {}}
        />
      ),
    },
  ];
  return (
    <NewComponent name="InventorsPanel">
      <Panel title="Who invents" padded={false}>
        <DataTable
          label="Inventors"
          columns={columns}
          rows={INVENTORS}
          rowKey={(i) => i.name}
          density="compact"
          responsive="table"
        />
      </Panel>
    </NewComponent>
  );
}

interface ContractRow {
  id: number;
  runs: number;
  me: number;
  te: number;
  price: number;
  where: string;
}

const CONTRACTS: ContractRow[] = [
  { id: 1, runs: 8, me: 4, te: 4, price: 31.5e6, where: 'Dodixie IX' },
  { id: 2, runs: 8, me: 4, te: 4, price: 33.0e6, where: 'Jita IV - Moon 4' },
  { id: 3, runs: 10, me: 2, te: 4, price: 30.0e6, where: 'Jita IV - Moon 4' },
];

function SalePanel() {
  const [price, setPrice] = useState<number | undefined>(30e6);
  const columns: DataTableColumn<ContractRow>[] = [
    {
      id: 'copy',
      header: 'Copy on contract',
      primary: true,
      render: (r) => `${r.runs} runs · ME ${r.me} / TE ${r.te}`,
    },
    { id: 'price', header: 'Asking', align: 'right', render: (r) => <Isk value={r.price} /> },
    {
      id: 'perRun',
      header: 'Per run',
      align: 'right',
      render: (r) => <Isk value={r.price / r.runs} />,
    },
    { id: 'where', header: 'Where', phoneHidden: true, render: (r) => r.where },
  ];
  return (
    <NewComponent name="InventionSalePanel">
      <Panel title="If you sell the copies" padded={false}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-3 text-sm">
          <label className="flex items-center gap-2 text-xs text-text-dim">
            Your price per copy
            <SourcingInput
              value={price}
              label="Your price per copy"
              inputMode="numeric"
              widthClassName="w-28"
              size="sm"
              parse={(raw) => Number(raw.replace(/[^0-9.]/g, '')) || undefined}
              onCommit={setPrice}
            />
          </label>
          <span>
            Margin <SignedIsk value={(price ?? 0) - costPerCopy(PICKED)} /> per copy
          </span>
          <span className="text-xs text-text-dim">
            Lowest comparable ask 31.5M · 3 on public contracts
          </span>
        </div>
        <IskFigureGroup>
          <DataTable
            label="Comparable contracts"
            columns={columns}
            rows={CONTRACTS}
            rowKey={(r) => r.id}
            density="compact"
            stackLayout="dense"
          />
        </IskFigureGroup>
      </Panel>
    </NewComponent>
  );
}

interface RunRecord {
  id: number;
  date: string;
  decryptor: string;
  attempts: number;
  succeeded: number;
  runsEach: number;
  spent: number;
  outcome: string;
}

const RECORDS: RunRecord[] = [
  {
    id: 1,
    date: 'Dec 3',
    decryptor: 'Parity',
    attempts: 5,
    succeeded: 3,
    runsEach: 4,
    spent: 17.3e6,
    outcome: 'Sold 2 at 13.5M · 1 in hangar',
  },
  {
    id: 2,
    date: 'Nov 28',
    decryptor: 'Optimized Augmentation',
    attempts: 4,
    succeeded: 1,
    runsEach: 8,
    spent: 23.8e6,
    outcome: 'Used by Ishtar ×10 (Nov)',
  },
];

function RunsPanel({ empty = false }: { empty?: boolean }) {
  const columns: DataTableColumn<RunRecord>[] = [
    { id: 'date', header: 'Logged', primary: true, render: (r) => r.date },
    { id: 'decryptor', header: 'Decryptor', phoneHidden: true, render: (r) => r.decryptor },
    {
      id: 'result',
      header: 'Result',
      align: 'right',
      render: (r) => `${r.succeeded} of ${r.attempts} succeeded`,
    },
    {
      id: 'copies',
      header: 'Copies',
      align: 'right',
      render: (r) => `${r.succeeded} × ${r.runsEach} runs`,
    },
    { id: 'spent', header: 'Spent', align: 'right', render: (r) => <Isk value={r.spent} /> },
    {
      id: 'perCopy',
      header: 'Per copy',
      align: 'right',
      render: (r) => <Isk value={r.spent / Math.max(1, r.succeeded)} />,
    },
    { id: 'outcome', header: 'Went to', render: (r) => r.outcome },
  ];
  return (
    <NewComponent name="InventionRunsPanel">
      <Panel
        title="Invention Runs"
        actions={
          <Button size="sm" variant="primary">
            Log invention
          </Button>
        }
        padded={false}
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 pt-3 text-xs text-text-dim">
          <Pill tone="warning">5 delivered jobs not logged</Pill>
          {!empty && <span>9 attempts · 4 succeeded (44%, expected 44%) · 10.3M per copy</span>}
        </div>
        {empty ? (
          <p className="px-4 py-6 text-center text-sm text-text-dim">
            Nothing logged yet. Log a batch when its jobs deliver: it is filled in from the jobs,
            and records what the copies really cost.
          </p>
        ) : (
          <IskFigureGroup>
            <DataTable
              label="Invention Runs"
              columns={columns}
              rows={RECORDS}
              rowKey={(r) => r.id}
              onRowClick={() => {}}
              density="compact"
              stackLayout="dense"
            />
          </IskFigureGroup>
        )}
      </Panel>
    </NewComponent>
  );
}

const RESERVE_PANEL_ROOM = 'min-[80rem]:[body:has([data-slide-over=right])_&]:pr-[26rem]';

const SAMPLE_PLAN: BuildPlanRecord = {
  id: 'mockup-invention-plan',
  characterId: 1,
  name: 'Ishtar Blueprint copy',
  blueprintTypeID: 1213,
  runs: 1,
  me: 10,
  te: 20,
  facility: 'raitaru',
  rigFit: ['none', 'none', 'none'],
  security: 'lowsec',
  hubId: 'jita',
  buildSystemId: 30003888,
  buildSystemName: 'Badivefi',
  buildLocationName: 'K2-18 R&D',
  facilityTaxPct: 1.5,
  materialPricePct: 100,
  updatedAt: 0,
};

function SetupBlock({
  title,
  value,
  children,
}: {
  title: string;
  value: string;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="flex items-baseline justify-between gap-3 border-b border-line pb-1">
        <Eyebrow as="h3">{title}</Eyebrow>
        <span className="min-w-0 truncate text-xs text-text">{value}</span>
      </div>
      <div className="mt-2 flex flex-col gap-3">{children}</div>
    </section>
  );
}

function InventionSetupPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [plan, setPlan] = useState<BuildPlanRecord>(SAMPLE_PLAN);
  const [source, setSource] = useState('bpo');
  const [copyFirst, setCopyFirst] = useState<'copy' | 'have'>('copy');
  const update = (patch: PlanPatch) => setPlan((current) => ({ ...current, ...patch }));
  return (
    <SlideOver
      open={open}
      onClose={onClose}
      title="Plan setup"
      subtitle="Ishtar Blueprint copy · changes apply as you edit"
    >
      <NewComponent name="InventionSetupSections">
        <div className="space-y-5 p-4 text-xs">
          <SetupBlock title="Copy from" value="Vexor Blueprint · original">
            <label className="flex flex-col gap-1">
              Source blueprint
              <Select value={source} onValueChange={setSource}>
                <SelectTrigger aria-label="Source blueprint">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bpo">
                    Vexor Blueprint · original · ME 10 / TE 20 · Aria Vey
                  </SelectItem>
                  <SelectItem value="bpc">Vexor Blueprint · 3 copies × 1 run · Kira Tal</SelectItem>
                </SelectContent>
              </Select>
            </label>
            <SegmentedControl
              label="T1 copies"
              size="sm"
              uppercase={false}
              options={[
                { value: 'copy', label: 'Copy first (adds a copy job)' },
                { value: 'have', label: 'Use copies I have' },
              ]}
              value={copyFirst}
              onChange={setCopyFirst}
            />
          </SetupBlock>
          <SetupBlock title="Invent at" value="K2-18 R&D · Raitaru · Badivefi (0.4)">
            <PlanBuildLocationFields
              plan={plan}
              activity="manufacturing"
              hub={DEFAULT_TRADE_HUB}
              facilityPreset={FACILITY_PRESETS[plan.facility]}
              buildSystem={{ id: 30003888, name: 'Badivefi' }}
              buildLocationName={plan.buildLocationName ?? null}
              costIndexMissing={false}
              snapshot={null}
              update={update}
              movePlan={update}
            />
          </SetupBlock>
          <SetupBlock title="Prices" value="Jita · Buy now at 100%">
            <PlanPricingFields plan={plan} update={update} />
          </SetupBlock>
        </div>
      </NewComponent>
    </SlideOver>
  );
}

function InventionPlanPage({
  empty = false,
  setupOpen = false,
  decryptorPicked = null,
}: {
  empty?: boolean;
  setupOpen?: boolean;
  decryptorPicked?: string | null;
}) {
  const [open, setOpen] = useState(setupOpen);
  return (
    <>
      <div className={`mx-auto max-w-page space-y-4 px-4 py-4 ${RESERVE_PANEL_ROOM}`}>
        <InventionHero onEditSetup={() => setOpen(true)} />
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start">
          <InputsPanel />
          <CostsPanel />
        </div>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] xl:items-start">
          <DecryptorPanel initialPicked={decryptorPicked} />
          <div className="space-y-4">
            <InventorsPanel />
            <SalePanel />
          </div>
        </div>
        <RunsPanel empty={empty} />
      </div>
      <InventionSetupPanel open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function EditRunDialog() {
  const [goesTo, setGoesTo] = useState('sell');
  return (
    <Modal
      open
      onClose={() => {}}
      title="Invention run · Dec 3"
      placement="medium"
      footer={
        <DialogFooter>
          <Button variant="danger">Delete</Button>
          <Button>Cancel</Button>
          <Button variant="primary">Save</Button>
        </DialogFooter>
      }
    >
      <NewComponent name="InventionRunEditModal">
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <NumberBox label="Attempts" value={5} />
            <NumberBox label="Succeeded" value={3} />
            <NumberBox label="Runs per copy" value={4} />
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <NumberBox label="Material cost" value={15_550_000} widthClassName="w-32" />
            <NumberBox label="Job fees" value={1_750_000} widthClassName="w-32" />
          </div>
          <IskFigureGroup>
            <ValueList variant="plain">
              <ValueRow label="Spent" value={<Isk value={17.3e6} />} />
              <ValueRow label="Per copy" value={<Isk value={17.3e6 / 3} />} tone="success" />
            </ValueList>
          </IskFigureGroup>
          <div>
            <p className="mb-1 text-xs text-text-dim">The 3 copies</p>
            <SegmentedControl
              label="Where the copies went"
              size="sm"
              uppercase={false}
              options={[
                { value: 'feed', label: 'Used in a Build Plan' },
                { value: 'keep', label: 'Kept' },
                { value: 'sell', label: 'Sold' },
              ]}
              value={goesTo}
              onChange={setGoesTo}
            />
          </div>
          {goesTo === 'sell' && (
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <NumberBox label="Sold" value={2} />
              <NumberBox label="Price each" value={13_500_000} widthClassName="w-32" />
            </div>
          )}
        </div>
      </NewComponent>
    </Modal>
  );
}

interface DeliveredJob {
  id: number;
  who: string;
  delivered: string;
  result: string;
}

const DELIVERED: DeliveredJob[] = [
  { id: 1, who: 'Aria Vey', delivered: 'Today 11:02', result: '1 of 1 succeeded' },
  { id: 2, who: 'Aria Vey', delivered: 'Today 11:02', result: '0 of 1 succeeded' },
  { id: 3, who: 'Aria Vey', delivered: 'Today 11:02', result: '0 of 1 succeeded' },
  { id: 4, who: 'Kira Tal', delivered: 'Today 13:40', result: '1 of 1 succeeded' },
  { id: 5, who: 'Kira Tal', delivered: 'Today 13:40', result: '0 of 1 succeeded' },
];

function LogDialog() {
  return (
    <Modal
      open
      onClose={() => {}}
      title="Log invention · Ishtar Blueprint copy"
      placement="medium"
      footer={
        <DialogFooter>
          <Button>Cancel</Button>
          <Button variant="primary">Log 5 attempts</Button>
        </DialogFooter>
      }
    >
      <NewComponent name="LogInventionDialog">
        <div className="space-y-4 text-sm">
          <div>
            <p className="mb-1 text-xs text-text-dim">Delivered jobs (filled in from EVE)</p>
            <ul className="divide-y divide-line rounded-xs border border-line">
              {DELIVERED.map((j) => (
                <li key={j.id}>
                  <label className={`${tappableRowClassName} flex items-center gap-3 px-3 py-1.5`}>
                    <Checkbox checked onChange={() => {}} aria-label={`Job ${j.id}`} />
                    <span className="flex-1">{j.who}</span>
                    <span className="text-xs text-text-dim">{j.delivered}</span>
                    <span className={j.result.startsWith('0') ? 'text-text-dim' : ''}>
                      {j.result}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <NumberBox label="Attempts" value={5} />
            <NumberBox label="Succeeded" value={2} />
            <span className="text-xs text-text-dim">
              Decryptor: Optimized Augmentation · copies 8 runs, ME 4 / TE 4
            </span>
          </div>
          <IskFigureGroup>
            <ValueList variant="plain">
              <ValueRow
                label="Datacores and decryptors (your prices, editable)"
                value={<Isk value={28e6} />}
              />
              <ValueRow
                label="Copy and invention job fees (from EVE)"
                value={<Isk value={1.75e6} />}
              />
              <ValueRow label="Spent" value={<Isk value={29.75e6} />} />
              <ValueRow label="Per copy" value={<Isk value={14.9e6} />} tone="success" />
            </ValueList>
          </IskFigureGroup>
          <div>
            <p className="mb-1 text-xs text-text-dim">The 2 copies</p>
            <SegmentedControl
              label="Where the copies go"
              size="sm"
              uppercase={false}
              options={[
                { value: 'feed', label: 'Use in Ishtar ×10' },
                { value: 'keep', label: 'Keep' },
                { value: 'sell', label: 'Sell' },
              ]}
              value="feed"
              onChange={() => {}}
            />
          </div>
        </div>
      </NewComponent>
    </Modal>
  );
}

function NewPlanSearch() {
  const rows = [
    {
      name: 'Ishtar',
      kind: 'Build Plan',
      what: 'Builds the ship. Needs an Ishtar Blueprint copy.',
    },
    {
      name: 'Ishtar Blueprint copy',
      kind: 'Invention Plan',
      what: 'Invents copies from your Vexor Blueprint, to build with or to sell.',
    },
    { name: 'Vexor', kind: 'Build Plan', what: 'Builds the ship. Vexor Blueprint owned.' },
  ];
  return (
    <div className="mx-auto max-w-page space-y-4 px-4 py-4">
      <PageHeader title="Industry" />
      <Panel title="New plan">
        <div className="max-w-xl space-y-2">
          <SearchInput
            value="ishtar"
            onChange={() => {}}
            placeholder="Item or blueprint"
            aria-label="Item or blueprint"
          />
          <NewComponent name="PlanKindRows">
            <ul className="divide-y divide-line rounded-xs border border-line">
              {rows.map((r, i) => (
                <li
                  key={r.name}
                  className={`flex items-start justify-between gap-3 px-3 py-2 ${i === 1 ? 'bg-panel-2' : ''}`}
                >
                  <span>
                    <span className="text-accent">{r.name}</span>
                    <span className="block text-xs text-text-dim">{r.what}</span>
                  </span>
                  <Pill tone={r.kind === 'Invention Plan' ? 'accent' : 'neutral'}>{r.kind}</Pill>
                </li>
              ))}
            </ul>
          </NewComponent>
          <p className="text-xs text-text-dim">
            What you pick decides the plan: a ship or module makes a Build Plan, a T2 blueprint copy
            makes an Invention Plan.
          </p>
        </div>
      </Panel>
    </div>
  );
}

interface SourceRow {
  id: string;
  name: string;
  detail: string;
  perRun: number | null;
  kind: 'owned' | 'plan' | 'estimate' | 'contract';
}

const BUILD_SOURCES: SourceRow[] = [
  { id: 'owned', kind: 'owned', name: 'Your copy', detail: '2 runs · ME 4 / TE 4', perRun: null },
  {
    id: 'plan',
    kind: 'plan',
    name: 'Your Invention Plan',
    detail: '1 copy × 8 runs · Optimized Augmentation · ME 4 / TE 4',
    perRun: buildCostPerRun(PICKED),
  },
  {
    id: 'parity',
    kind: 'estimate',
    name: 'Invent · Parity',
    detail: '2 copies × 4 runs · ME 3 / TE 2 · estimate',
    perRun: 0.38e6,
  },
  {
    id: 'accelerant',
    kind: 'estimate',
    name: 'Invent · Accelerant',
    detail: '4 copies × 2 runs · ME 4 / TE 14 · estimate',
    perRun: 0.86e6,
  },
  {
    id: 'contract',
    kind: 'contract',
    name: 'Contract · Dodixie',
    detail: '8 runs · ME 4 / TE 4',
    perRun: 1.54e6,
  },
];

function BuildPicker() {
  const [picked, setPicked] = useState('plan');
  const columns: DataTableColumn<SourceRow>[] = [
    {
      id: 'source',
      header: 'Source',
      primary: true,
      render: (r) => (
        <span>
          <span className="flex items-center gap-2">
            <span className={r.id === picked ? 'text-accent' : ''}>{r.name}</span>
            {r.id === picked && <Pill tone="accent">Using</Pill>}
            {r.kind === 'owned' && <Pill>Used first</Pill>}
            {r.kind === 'plan' && <Pill tone="warning">New row</Pill>}
          </span>
          <span className="block text-xs text-text-dim">{r.detail}</span>
        </span>
      ),
    },
    {
      id: 'perRun',
      header: 'Build cost / run',
      align: 'right',
      headerTooltip: 'Per run, plus what the copy’s ME saves or adds on materials.',
      render: (r) =>
        r.perRun === null ? (
          <span className="text-text-dim">owned</span>
        ) : (
          <IskAmount value={r.perRun} />
        ),
    },
    {
      id: 'action',
      header: '',
      align: 'right',
      render: (r) =>
        r.kind === 'estimate' ? (
          <Button size="sm" variant="ghost">
            Plan it
          </Button>
        ) : null,
    },
  ];
  return (
    <Modal open onClose={() => {}} title="Ishtar Blueprint · 10 runs" placement="wide">
      <p className="mb-3 text-sm text-text-dim">
        Your 2-run copy is used first. The 8 runs left come from the row you pick. “Plan it” makes
        an Invention Plan for that decryptor that feeds this plan.
      </p>
      <IskFigureGroup>
        <DataTable
          label="Blueprint sources"
          columns={columns}
          rows={BUILD_SOURCES}
          rowKey={(r) => r.id}
          selectedRowKey={picked}
          onRowClick={(r) => {
            if (r.kind !== 'owned') setPicked(r.id);
          }}
          density="compact"
          responsive="table"
        />
      </IskFigureGroup>
    </Modal>
  );
}

interface JobRow {
  id: number;
  plan: string | null;
  blueprint: string;
  activity: 'Copying' | 'Invention' | 'Manufacturing';
  character: string;
  runs: string;
  progress: number;
  when: string;
}

const JOBS: JobRow[] = [
  {
    id: 1,
    plan: 'Ishtar Blueprint copy',
    blueprint: 'Vexor Blueprint',
    activity: 'Invention',
    character: 'Kira Tal',
    runs: '1',
    progress: 66,
    when: '9h 12m',
  },
  {
    id: 2,
    plan: 'Ishtar Blueprint copy',
    blueprint: 'Vexor Blueprint',
    activity: 'Invention',
    character: 'Kira Tal',
    runs: '1',
    progress: 66,
    when: '9h 12m',
  },
  {
    id: 3,
    plan: 'Hammerhead II Blueprint copy',
    blueprint: 'Hammerhead I Blueprint',
    activity: 'Copying',
    character: 'Aria Vey',
    runs: '20 × 1',
    progress: 15,
    when: '6h 10m',
  },
  {
    id: 4,
    plan: 'Drake ×5',
    blueprint: 'Drake Blueprint',
    activity: 'Manufacturing',
    character: 'Aria Vey',
    runs: '5',
    progress: 63,
    when: '9h 30m',
  },
  {
    id: 5,
    plan: null,
    blueprint: 'Rifter Blueprint',
    activity: 'Manufacturing',
    character: 'Kira Tal',
    runs: '10',
    progress: 30,
    when: '1h 05m',
  },
];

const HISTORY: JobRow[] = [
  {
    id: 11,
    plan: 'Ishtar Blueprint copy',
    blueprint: 'Vexor Blueprint',
    activity: 'Invention',
    character: 'Aria Vey',
    runs: '1 of 1 succeeded',
    progress: 100,
    when: '2h ago',
  },
  {
    id: 12,
    plan: 'Ishtar Blueprint copy',
    blueprint: 'Vexor Blueprint',
    activity: 'Invention',
    character: 'Aria Vey',
    runs: '0 of 1 succeeded',
    progress: 100,
    when: '2h ago',
  },
  {
    id: 13,
    plan: 'Ishtar Blueprint copy',
    blueprint: 'Vexor Blueprint',
    activity: 'Copying',
    character: 'Aria Vey',
    runs: '5 × 1',
    progress: 100,
    when: '1d 6h ago',
  },
  {
    id: 14,
    plan: 'Drake ×5',
    blueprint: 'Drake Blueprint',
    activity: 'Manufacturing',
    character: 'Aria Vey',
    runs: '5',
    progress: 100,
    when: '2d ago',
  },
];

function JobsListMockup({ initialTab = 'active' }: { initialTab?: 'active' | 'history' }) {
  const [tab, setTab] = useState<string>(initialTab);
  const active = tab === 'active';
  const columns: DataTableColumn<JobRow>[] = [
    {
      id: 'blueprint',
      header: 'Blueprint',
      primary: true,
      render: (r) => <span className="text-accent">{r.blueprint}</span>,
    },
    { id: 'activity', header: 'Activity', render: (r) => r.activity },
    { id: 'character', header: 'Character', phoneHidden: true, render: (r) => r.character },
    {
      id: 'plan',
      header: 'Plan',
      render: (r) =>
        r.plan ? (
          <NewComponent name="JobPlanLink">
            <a href="#plan" className={entityLinkClassName()}>
              {r.plan}
            </a>
          </NewComponent>
        ) : (
          <span className="text-text-dim">—</span>
        ),
    },
    {
      id: 'runs',
      header: 'Runs',
      align: 'right',
      render: (r) => (
        <span className={r.runs.startsWith('0 of') ? 'text-text-dim' : ''}>{r.runs}</span>
      ),
    },
    ...(active
      ? [
          {
            id: 'progress',
            header: 'Progress',
            phoneHidden: true,
            render: (r: JobRow) => (
              <ProgressBar label="Progress" value={r.progress} size="xs" className="w-24" />
            ),
          },
          {
            id: 'endsIn',
            header: 'Ends in',
            align: 'right' as const,
            render: (r: JobRow) => r.when,
          },
        ]
      : [
          {
            id: 'delivered',
            header: 'Delivered',
            align: 'right' as const,
            render: (r: JobRow) => r.when,
          },
        ]),
  ];
  return (
    <div className="mx-auto max-w-page space-y-4 px-4 py-4">
      <PageHeader title="Industry" />
      <Panel title="Jobs">
        <Tabs
          tabsId="jobs-mock"
          label="Jobs"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'active', label: 'Active' },
            { id: 'history', label: 'History' },
          ]}
        />
        <div className="my-3 flex flex-wrap items-center gap-2">
          <FilterChip
            label="Manufacturing"
            selected={false}
            onToggle={() => {}}
            count={active ? 2 : 1}
          />
          <FilterChip label="Copying" selected={false} onToggle={() => {}} count={1} />
          <FilterChip label="Invention" selected={false} onToggle={() => {}} count={2} />
          {active && (
            <span className="ml-auto text-xs text-text-dim">
              Science slots free: Aria Vey 8 of 9 · Kira Tal 3 of 5
            </span>
          )}
        </div>
        <DataTable
          label={active ? 'Active jobs' : 'Job history'}
          columns={columns}
          rows={active ? JOBS : HISTORY}
          rowKey={(r) => r.id}
          density="compact"
          stackLayout="dense"
        />
      </Panel>
    </div>
  );
}

const meta = {
  title: 'mockups/InventionPlanning',
  tags: ['!manifest'],
  parameters: { layout: 'fullscreen' },
  loaders: [
    async () => {
      await db.tokens.put({
        characterId: SAMPLE_PLAN.characterId,
        accessToken: 'mockup',
        refreshToken: 'mockup',
        expiresAt: 0,
        scopes: [ESI_REGISTRY.getCharacterSearch.scope],
      });
      useActiveCharacter.setState({ activeCharacterId: SAMPLE_PLAN.characterId, hydrated: true });
      return {};
    },
  ],
  render: () => <InventionPlanPage />,
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const InventionPlan: Story = {};

export const InventionPlanNew: Story = { render: () => <InventionPlanPage empty /> };

export const InventionPlanSetup: Story = { render: () => <InventionPlanPage setupOpen /> };

export const DecryptorOverridden: Story = {
  render: () => <InventionPlanPage decryptorPicked="parity" />,
};

export const EditInventionRun: Story = { render: () => <EditRunDialog /> };

export const LogInvention: Story = { render: () => <LogDialog /> };

export const NewPlan: Story = { render: () => <NewPlanSearch /> };

export const BuildPlanPicker: Story = { render: () => <BuildPicker /> };

export const JobsActive: Story = { render: () => <JobsListMockup /> };

export const JobsHistory: Story = { render: () => <JobsListMockup initialTab="history" /> };

export const InventionPlanPhone: Story = {
  globals: { viewport: { value: 'mobile1', isRotated: false } },
};

export const JobsPhone: Story = {
  render: () => <JobsListMockup />,
  globals: { viewport: { value: 'mobile1', isRotated: false } },
};
