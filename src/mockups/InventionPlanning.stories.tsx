import { useState, type ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  Button,
  DataTable,
  Disclosure,
  Eyebrow,
  FilterChip,
  IskAmount,
  IskFigureGroup,
  Modal,
  PageHeader,
  Panel,
  ProgressBar,
  StatChip,
  StatChips,
  Tabs,
  ValueList,
  ValueRow,
  entityLinkClassName,
  type DataTableColumn,
} from '@/components/ui';
import { HintText } from '@/components/ui/HintText';
import { Pill } from '@/components/ui/Pill';
import { SourcingInput } from '@/features/industry/SourcingInput';
import { NewComponent } from './NewComponent';

const PLAN_RUNS = 10;
const SHORTFALL = 8;
const DATACORES = 1.6e6;
const JOB_FEES = 0.35e6;
const BASE_CHANCE = 0.364;

interface Decryptor {
  id: string;
  name: string;
  multiplier: number;
  runs: number;
  me: number;
  te: number;
  price: number;
  materialsPerRun: number;
}

const DECRYPTORS: Decryptor[] = [
  {
    id: 'none',
    name: 'No decryptor',
    multiplier: 1,
    runs: 1,
    me: 2,
    te: 4,
    price: 0,
    materialsPerRun: 0,
  },
  {
    id: 'accelerant',
    name: 'Accelerant',
    multiplier: 1.2,
    runs: 2,
    me: 4,
    te: 14,
    price: 0.9e6,
    materialsPerRun: -2.4e6,
  },
  {
    id: 'attainment',
    name: 'Attainment',
    multiplier: 1.8,
    runs: 5,
    me: 1,
    te: 8,
    price: 1.2e6,
    materialsPerRun: 1.2e6,
  },
  {
    id: 'augmentation',
    name: 'Augmentation',
    multiplier: 0.6,
    runs: 10,
    me: 0,
    te: 6,
    price: 0.6e6,
    materialsPerRun: 2.4e6,
  },
  {
    id: 'optAttainment',
    name: 'Optimized Attainment',
    multiplier: 1.9,
    runs: 3,
    me: 3,
    te: 2,
    price: 3.5e6,
    materialsPerRun: -1.2e6,
  },
  {
    id: 'optAugmentation',
    name: 'Optimized Augmentation',
    multiplier: 0.9,
    runs: 8,
    me: 4,
    te: 4,
    price: 4e6,
    materialsPerRun: -2.4e6,
  },
  {
    id: 'parity',
    name: 'Parity',
    multiplier: 1.5,
    runs: 4,
    me: 3,
    te: 2,
    price: 1.5e6,
    materialsPerRun: -1.2e6,
  },
  {
    id: 'process',
    name: 'Process',
    multiplier: 1.1,
    runs: 1,
    me: 5,
    te: 10,
    price: 0.5e6,
    materialsPerRun: -3.6e6,
  },
  {
    id: 'symmetry',
    name: 'Symmetry',
    multiplier: 1,
    runs: 3,
    me: 3,
    te: 12,
    price: 0.6e6,
    materialsPerRun: -1.2e6,
  },
];

const chanceOf = (d: Decryptor) => Math.min(1, BASE_CHANCE * d.multiplier);
const copiesFor = (d: Decryptor) => Math.ceil(SHORTFALL / d.runs);
const attemptCost = (d: Decryptor) => DATACORES + JOB_FEES + d.price;
const expectedAttempts = (d: Decryptor) => copiesFor(d) / chanceOf(d);
const costPerRun = (d: Decryptor) =>
  (expectedAttempts(d) * attemptCost(d)) / SHORTFALL + d.materialsPerRun;

const RANKED = [...DECRYPTORS].sort((a, b) => costPerRun(a) - costPerRun(b));
const PICKED = RANKED[0]!;

interface Inventor {
  name: string;
  chance: number;
  free: number;
  max: number;
  attempts: number;
  skillNote?: string;
}

const INVENTORS: Inventor[] = [
  {
    name: 'Aria Vey',
    chance: 0.328,
    free: 3,
    max: 9,
    attempts: 3,
    skillNote: 'Starship Eng. IV · V adds 1.0%',
  },
  { name: 'Kira Tal', chance: 0.341, free: 2, max: 5, attempts: 2 },
];

function pct(n: number, digits = 0): string {
  return `${(n * 100).toFixed(digits)}%`;
}

const SURE = 1 - INVENTORS.reduce((miss, i) => miss * (1 - i.chance) ** i.attempts, 1);

const Isk = ({ value }: { value: number }) => <IskAmount value={value} />;

type Phase = 'planned' | 'enough' | 'short';

function NumberBox({ label, value }: { label: string; value: number }) {
  const [v, setV] = useState<number | undefined>(value);
  return (
    <label className="flex items-center gap-2 text-xs text-text-dim">
      {label}
      <SourcingInput
        value={v}
        label={label}
        inputMode="numeric"
        widthClassName="w-14"
        size="sm"
        parse={(raw) => (raw.trim() === '' ? undefined : Math.max(1, Math.round(Number(raw))))}
        onCommit={setV}
      />
    </label>
  );
}

function PlanHero({ phase }: { phase: Phase }) {
  const profit = phase === 'short' ? 301.2e6 : 337.6e6;
  return (
    <>
      <PageHeader title="Ishtar" meta={<span className="text-xs text-text-dim">Build Plan</span>} />
      <Panel title={`${PLAN_RUNS} runs · ${PLAN_RUNS} units`}>
        <IskFigureGroup>
          <StatChips>
            <StatChip
              label="Profit"
              value={
                <span>
                  +<Isk value={profit} /> ISK
                </span>
              }
              tone="success"
              emphasis
            />
            <StatChip
              label="Invention luck"
              value={
                <HintText content="Expected cost is used for the verdict. 9 times in 10 the profit lands between these two figures, depending on how many attempts succeed.">
                  <span>
                    <Isk value={profit - 41e6} /> – <Isk value={profit + 26e6} />
                  </span>
                </HintText>
              }
            />
            <StatChip label="Cost" value={<Isk value={1.182e9} />} />
            <StatChip label="Revenue" value={<Isk value={1.52e9} />} />
          </StatChips>
        </IskFigureGroup>
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
          <NumberBox label="Runs" value={PLAN_RUNS} />
          <NewComponent name="AttemptsControl">
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <NumberBox label="Invention attempts" value={5} />
              <span className="text-xs">
                <b className="text-success">{pct(SURE)}</b>
                <span className="text-text-dim"> to get the 1 copy needed · expect 1.7</span>
              </span>
            </span>
          </NewComponent>
        </div>
        <div className="-mx-4 -mb-4 mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line bg-bg/40 px-4 py-2 text-xs text-text-dim">
          <span>
            Blueprint:{' '}
            <button className="text-accent hover:underline">
              2 runs owned + Invent · {PICKED.name} · ME {PICKED.me} / TE {PICKED.te}
            </button>
          </span>
          <span>
            Invent at: <button className="text-accent hover:underline">Same as build</button>
          </span>
          <span>Build at K2-18 R&D · Raitaru · Badivefi</span>
          <span>Prices: Jita · Buy now</span>
        </div>
      </Panel>
    </>
  );
}

type StepState = 'done' | 'running' | 'next' | 'later';
type StepTone = 'good' | 'warn' | 'dim';

interface Step {
  name: string;
  what: string;
  state: StepState;
  status: string;
  tone: StepTone;
  action?: ReactNode;
}

function stepsFor(phase: Phase): Step[] {
  if (phase === 'planned')
    return [
      {
        name: 'Copy',
        what: 'Vexor Blueprint · 1 job · 5 copies × 1 run · Aria Vey · 3h 40m',
        state: 'next',
        status: 'Start first',
        tone: 'dim',
      },
      {
        name: 'Hand over',
        what: '2 Vexor copies to Kira Tal',
        state: 'later',
        status: 'After the copy',
        tone: 'dim',
      },
      {
        name: 'Invent',
        what: '5 jobs · Aria Vey 3 · Kira Tal 2 · 1d 4h · one wave',
        state: 'later',
        status: 'Waits on copies',
        tone: 'dim',
      },
      {
        name: 'Build',
        what: '2 jobs · your 2-run copy + the 8-run invented copy · 1d 22h',
        state: 'later',
        status: 'Waits on invention',
        tone: 'dim',
      },
    ];
  if (phase === 'enough')
    return [
      {
        name: 'Copy',
        what: 'Vexor Blueprint · 5 copies × 1 run',
        state: 'done',
        status: 'Delivered',
        tone: 'good',
      },
      {
        name: 'Hand over',
        what: '2 Vexor copies to Kira Tal',
        state: 'done',
        status: 'In Kira Tal’s hangar',
        tone: 'good',
      },
      {
        name: 'Invent',
        what: '3 of 5 delivered: 1 succeeded · 2 still running on Kira Tal, 9h 12m',
        state: 'running',
        status: 'Enough copies',
        tone: 'good',
      },
      {
        name: 'Build',
        what: '2 jobs · 2-run copy + 8-run copy, both in Aria Vey’s hangar',
        state: 'next',
        status: 'Ready to start',
        tone: 'good',
      },
    ];
  return [
    {
      name: 'Copy',
      what: 'Vexor Blueprint · 5 copies × 1 run',
      state: 'done',
      status: 'Delivered',
      tone: 'good',
    },
    {
      name: 'Hand over',
      what: '2 Vexor copies to Kira Tal',
      state: 'done',
      status: 'Done',
      tone: 'good',
    },
    {
      name: 'Invent',
      what: '5 of 5 delivered: 0 succeeded',
      state: 'running',
      status: 'Short 1 copy',
      tone: 'warn',
      action: (
        <Button size="sm" variant="primary">
          Plan 5 more attempts
        </Button>
      ),
    },
    {
      name: 'Build',
      what: 'Your 2-run copy is ready · 8 runs still to invent',
      state: 'later',
      status: 'Waits on invention',
      tone: 'dim',
    },
  ];
}

const STEP_TONE: Record<StepTone, string> = {
  good: 'text-success',
  warn: 'text-warning',
  dim: 'text-text-dim',
};

function StepMark({ state }: { state: StepState }) {
  const cls =
    state === 'done'
      ? 'border-success bg-success/15 text-success'
      : state === 'running'
        ? 'border-accent text-accent'
        : state === 'next'
          ? 'border-accent bg-accent text-accent-contrast'
          : 'border-line-bright text-text-dim';
  return (
    <span
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[0.6875rem] ${cls}`}
      aria-hidden
    >
      {state === 'done' ? '✓' : state === 'running' ? '•' : ''}
    </span>
  );
}

function Steps({ phase }: { phase: Phase }) {
  return (
    <NewComponent name="InventionSteps">
      <ol className="divide-y divide-line">
        {stepsFor(phase).map((s) => (
          <li
            key={s.name}
            className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1 py-2 md:grid-cols-[auto_6rem_1fr_auto_auto]"
          >
            <StepMark state={s.state} />
            <span className="font-semibold">{s.name}</span>
            <span className="col-span-3 col-start-2 row-start-2 text-sm text-text-dim md:col-span-1 md:col-start-3 md:row-start-1">
              {s.what}
            </span>
            <span className={`justify-self-end text-xs ${STEP_TONE[s.tone]}`}>{s.status}</span>
            {s.action ? (
              <span className="col-span-3 col-start-2 md:col-span-1 md:col-start-5 md:row-start-1">
                {s.action}
              </span>
            ) : (
              <span className="hidden md:block" />
            )}
          </li>
        ))}
      </ol>
    </NewComponent>
  );
}

function InventorsTable() {
  const columns: DataTableColumn<Inventor>[] = [
    {
      id: 'name',
      header: 'Inventor',
      primary: true,
      render: (i) => (
        <span>
          {i.name}
          {i.skillNote && (
            <span className="block text-[0.6875rem] text-warning">{i.skillNote}</span>
          )}
        </span>
      ),
    },
    { id: 'chance', header: 'Chance', align: 'right', render: (i) => pct(i.chance, 1) },
    { id: 'slots', header: 'Slots free', align: 'right', render: (i) => `${i.free} of ${i.max}` },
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
    <DataTable
      label="Inventors"
      columns={columns}
      rows={INVENTORS}
      rowKey={(i) => i.name}
      density="compact"
      responsive="table"
    />
  );
}

function InventionPanel({ phase }: { phase: Phase }) {
  const [costOpen, setCostOpen] = useState(false);
  return (
    <NewComponent name="InventionPanel">
      <Panel title="Invention">
        {phase === 'short' ? (
          <p className="text-sm">
            All 5 attempts failed. The <b>8 runs</b> still need <b>1 invented copy</b>; 5 more
            attempts give <b className="text-success">{pct(SURE)}</b>. The datacores and decryptors
            for them are back on the shopping list.
          </p>
        ) : (
          <p className="text-sm">
            You hold <b>2 runs</b> (Ishtar copy, ME 4). The other <b>8 runs</b> need{' '}
            <b>1 invented copy</b> with {PICKED.name} ({PICKED.runs} runs). 5 attempts across two
            pilots give <b className="text-success">{pct(SURE)}</b> to get it.
          </p>
        )}
        <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
          <div>
            <Eyebrow as="h3">Steps</Eyebrow>
            <Steps phase={phase} />
          </div>
          <div className="space-y-3">
            <div>
              <Eyebrow as="h3">Who invents</Eyebrow>
              <InventorsTable />
            </div>
            <Disclosure
              label="Cost per attempt"
              trailing={<Isk value={attemptCost(PICKED)} />}
              expanded={costOpen}
              onToggle={() => setCostOpen(!costOpen)}
            >
              <IskFigureGroup>
                <ValueList variant="plain">
                  <ValueRow
                    label="Datacore - Mechanical Engineering ×8"
                    value={<Isk value={0.64e6} />}
                  />
                  <ValueRow
                    label="Datacore - Gallentean Starship Engineering ×8"
                    value={<Isk value={0.96e6} />}
                  />
                  <ValueRow
                    label={`${PICKED.name} Decryptor`}
                    value={<Isk value={PICKED.price} />}
                  />
                  <ValueRow label="Copy job, 1 run" value={<Isk value={48e3} />} />
                  <ValueRow label="Invention job" value={<Isk value={302e3} />} />
                </ValueList>
              </IskFigureGroup>
            </Disclosure>
          </div>
        </div>
      </Panel>
    </NewComponent>
  );
}

interface MaterialRow {
  name: string;
  need: number;
  owned: number;
  price?: number;
  group: 'Build' | 'Invention';
}

const MATERIALS: MaterialRow[] = [
  { name: 'Vexor', need: 10, owned: 2, price: 11.8e6, group: 'Build' },
  { name: 'Fullerides', need: 23_520, owned: 0, price: 1_150, group: 'Build' },
  { name: 'Construction Blocks', need: 1_470, owned: 400, price: 9_300, group: 'Build' },
  { name: 'Morphite', need: 980, owned: 0, price: 26_400, group: 'Build' },
  { name: 'Datacore - Mechanical Engineering', need: 40, owned: 34, group: 'Invention' },
  { name: 'Datacore - Gallentean Starship Engineering', need: 40, owned: 0, group: 'Invention' },
  { name: 'Optimized Augmentation Decryptor', need: 5, owned: 0, group: 'Invention' },
];

function MaterialsPanel() {
  const columns: DataTableColumn<MaterialRow>[] = [
    { id: 'name', header: 'Material', primary: true, render: (r) => r.name },
    { id: 'need', header: 'Need', align: 'right', render: (r) => r.need.toLocaleString('en') },
    { id: 'owned', header: 'Owned', align: 'right', render: (r) => r.owned.toLocaleString('en') },
    {
      id: 'buy',
      header: 'To buy',
      align: 'right',
      render: (r) => (r.need - r.owned <= 0 ? '—' : (r.need - r.owned).toLocaleString('en')),
    },
    {
      id: 'cost',
      header: 'Cost',
      align: 'right',
      render: (r) =>
        r.price === undefined ? (
          <HintText content="Counted once, in the blueprint line at the expected cost per copy.">
            <span className="text-text-dim">in blueprint</span>
          </HintText>
        ) : (
          <Isk value={Math.max(0, r.need - r.owned) * r.price} />
        ),
    },
  ];
  return (
    <Panel
      title="Materials"
      padded={false}
      actions={
        <Button size="sm" variant="ghost">
          Copy shopping list
        </Button>
      }
    >
      <IskFigureGroup>
        <DataTable
          label="Materials"
          columns={columns}
          rows={MATERIALS}
          rowKey={(r) => r.name}
          density="compact"
          stackLayout="dense"
          groupBy={{
            key: (r) => r.group,
            renderHeader: (rows) =>
              rows[0]?.group === 'Invention' ? (
                <span>
                  Invention inputs · for 5 attempts <Pill tone="warning">New group</Pill>
                </span>
              ) : (
                'Build · 10 runs'
              ),
            defaultExpanded: () => true,
            allWidths: true,
          }}
        />
      </IskFigureGroup>
    </Panel>
  );
}

function PlanPage({ phase }: { phase: Phase }) {
  return (
    <div className="mx-auto max-w-page space-y-4 px-4 py-4">
      <PlanHero phase={phase} />
      <InventionPanel phase={phase} />
      <MaterialsPanel />
    </div>
  );
}

interface SourceRow {
  id: string;
  kind: 'owned' | 'contract' | 'invent';
  name: string;
  chance?: number;
  runs: number;
  copies?: number;
  attempts?: number;
  spare?: number;
  me: number;
  te: number;
  perRun: number;
}

const SOURCES: SourceRow[] = [
  { id: 'owned', kind: 'owned', name: 'Your copy · 2 runs', runs: 2, me: 4, te: 4, perRun: 0 },
  ...RANKED.map<SourceRow>((d) => ({
    id: d.id,
    kind: 'invent',
    name: d.id === 'none' ? 'Invent · no decryptor' : `Invent · ${d.name}`,
    chance: chanceOf(d),
    runs: d.runs,
    copies: copiesFor(d),
    attempts: Math.ceil(expectedAttempts(d)),
    spare: copiesFor(d) * d.runs - SHORTFALL,
    me: d.me,
    te: d.te,
    perRun: costPerRun(d),
  })),
  {
    id: 'contract',
    kind: 'contract',
    name: 'Contract · 10 runs, ME 2 · Jita',
    runs: 10,
    me: 2,
    te: 4,
    perRun: 9.8e6,
  },
];

function AcquisitionPicker() {
  const [picked, setPicked] = useState(PICKED.id);
  const columns: DataTableColumn<SourceRow>[] = [
    {
      id: 'source',
      header: 'Source',
      primary: true,
      stickyStart: true,
      render: (r) => (
        <span className="flex items-center gap-2">
          <span className={r.id === picked ? 'text-accent' : ''}>{r.name}</span>
          {r.id === picked && <Pill tone="accent">Using</Pill>}
          {r.kind === 'owned' && <Pill>Used first</Pill>}
        </span>
      ),
    },
    {
      id: 'chance',
      header: 'Chance',
      align: 'right',
      render: (r) => (r.chance ? pct(r.chance, 1) : '—'),
    },
    {
      id: 'copies',
      header: 'Copies × runs',
      align: 'right',
      phoneHidden: true,
      render: (r) => (r.copies ? `${r.copies} × ${r.runs}` : `1 × ${r.runs}`),
    },
    { id: 'attempts', header: 'Attempts', align: 'right', render: (r) => r.attempts ?? '—' },
    {
      id: 'spare',
      header: 'Spare runs',
      align: 'right',
      phoneHidden: true,
      render: (r) => (r.spare ? r.spare : '—'),
    },
    {
      id: 'mete',
      header: 'ME / TE',
      align: 'right',
      phoneHidden: true,
      render: (r) => `${r.me} / ${r.te}`,
    },
    {
      id: 'perRun',
      header: 'Cost / run',
      align: 'right',
      headerTooltip:
        'Expected invention cost per run still needed (whole copies, spare runs charged), plus what the copy’s ME saves or adds on materials.',
      render: (r) =>
        r.kind === 'owned' ? (
          <span className="text-text-dim">owned</span>
        ) : (
          <IskAmount value={r.perRun} />
        ),
    },
  ];
  return (
    <Modal open onClose={() => {}} title="Ishtar Blueprint · 10 runs" placement="wide">
      <p className="mb-3 text-sm text-text-dim">
        Your 2-run copy is used first. The 8 runs left come from the row you pick; cheapest first.
      </p>
      <IskFigureGroup>
        <DataTable
          label="Blueprint sources"
          columns={columns}
          rows={SOURCES}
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
    plan: 'Ishtar ×10',
    blueprint: 'Vexor Blueprint',
    activity: 'Invention',
    character: 'Kira Tal',
    runs: '1',
    progress: 66,
    when: '9h 12m',
  },
  {
    id: 2,
    plan: 'Ishtar ×10',
    blueprint: 'Vexor Blueprint',
    activity: 'Invention',
    character: 'Kira Tal',
    runs: '1',
    progress: 66,
    when: '9h 12m',
  },
  {
    id: 3,
    plan: 'Hammerhead II ×200',
    blueprint: 'Hammerhead I Blueprint',
    activity: 'Copying',
    character: 'Aria Vey',
    runs: '20 × 1',
    progress: 15,
    when: '6h 10m',
  },
  {
    id: 4,
    plan: null,
    blueprint: 'Drake Blueprint',
    activity: 'Manufacturing',
    character: 'Aria Vey',
    runs: '5',
    progress: 63,
    when: '9h 30m',
  },
];

const HISTORY: JobRow[] = [
  {
    id: 11,
    plan: 'Ishtar ×10',
    blueprint: 'Vexor Blueprint',
    activity: 'Invention',
    character: 'Aria Vey',
    runs: '1 of 1 succeeded',
    progress: 100,
    when: '2h ago',
  },
  {
    id: 12,
    plan: 'Ishtar ×10',
    blueprint: 'Vexor Blueprint',
    activity: 'Invention',
    character: 'Aria Vey',
    runs: '0 of 1 succeeded',
    progress: 100,
    when: '2h ago',
  },
  {
    id: 13,
    plan: 'Ishtar ×10',
    blueprint: 'Vexor Blueprint',
    activity: 'Invention',
    character: 'Aria Vey',
    runs: '0 of 1 succeeded',
    progress: 100,
    when: '2h ago',
  },
  {
    id: 14,
    plan: 'Ishtar ×10',
    blueprint: 'Vexor Blueprint',
    activity: 'Copying',
    character: 'Aria Vey',
    runs: '5 × 1',
    progress: 100,
    when: '1d 6h ago',
  },
  {
    id: 15,
    plan: null,
    blueprint: 'Drake Blueprint',
    activity: 'Manufacturing',
    character: 'Aria Vey',
    runs: '5',
    progress: 100,
    when: '2d ago',
  },
];

const PLAN_SUMMARY: Record<string, { active: string; history: string }> = {
  'Ishtar ×10': {
    active: 'Invent · 2 running · 1 of 1 copy in hand → build is ready',
    history: '3 invention attempts: 1 succeeded',
  },
  'Hammerhead II ×200': { active: 'Copy · 20 copies for 20 attempts, then invent', history: '' },
};

function JobsListMockup({ initialTab = 'active' }: { initialTab?: 'active' | 'history' }) {
  const [tab, setTab] = useState<string>(initialTab);
  const active = tab === 'active';
  const rows = active ? JOBS : HISTORY;
  const columns: DataTableColumn<JobRow>[] = [
    {
      id: 'blueprint',
      header: 'Blueprint',
      primary: true,
      render: (r) => <span className="text-accent">{r.blueprint}</span>,
    },
    { id: 'activity', header: 'Activity', render: (r) => r.activity },
    { id: 'character', header: 'Character', render: (r) => r.character },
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
          <FilterChip label="Manufacturing" selected={false} onToggle={() => {}} count={1} />
          <FilterChip label="Copying" selected={false} onToggle={() => {}} count={1} />
          <FilterChip
            label="Invention"
            selected={false}
            onToggle={() => {}}
            count={active ? 2 : 3}
          />
          {active && (
            <span className="ml-auto text-xs text-text-dim">
              Science slots free: Aria Vey 8 of 9 · Kira Tal 3 of 5
            </span>
          )}
        </div>
        <IskFigureGroup>
          <DataTable
            label={active ? 'Active jobs' : 'Job history'}
            columns={columns}
            rows={rows}
            rowKey={(r) => r.id}
            density="compact"
            stackLayout="dense"
            groupBy={{
              key: (r) => r.plan ?? 'none',
              renderHeader: (group) => {
                const plan = group[0]?.plan;
                if (!plan) return <span className="text-text-dim">Not in a plan</span>;
                const summary = PLAN_SUMMARY[plan]?.[active ? 'active' : 'history'];
                return (
                  <NewComponent name="JobPlanGroupHeader">
                    <span className="flex flex-wrap items-baseline gap-x-3">
                      <a href="#plan" className={entityLinkClassName('font-semibold')}>
                        {plan}
                      </a>
                      {summary && <span className="text-xs text-text-dim">{summary}</span>}
                    </span>
                  </NewComponent>
                );
              },
              defaultExpanded: () => true,
              allWidths: true,
            }}
          />
        </IskFigureGroup>
      </Panel>
    </div>
  );
}

const meta = {
  title: 'mockups/InventionPlanning',
  tags: ['!manifest'],
  parameters: { layout: 'fullscreen' },
  render: () => <PlanPage phase="planned" />,
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const PlanPlanned: Story = {};

export const PlanEnoughCopies: Story = { render: () => <PlanPage phase="enough" /> };

export const PlanShortOfCopies: Story = { render: () => <PlanPage phase="short" /> };

export const BlueprintPicker: Story = { render: () => <AcquisitionPicker /> };

export const JobsActive: Story = { render: () => <JobsListMockup /> };

export const JobsHistory: Story = { render: () => <JobsListMockup initialTab="history" /> };

export const PlanPhone: Story = { globals: { viewport: { value: 'mobile1', isRotated: false } } };

export const JobsPhone: Story = {
  render: () => <JobsListMockup />,
  globals: { viewport: { value: 'mobile1', isRotated: false } },
};
