import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import {
  Button,
  DataTable,
  FilterChip,
  Panel,
  ProgressBar,
  SegmentedControl,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import { buttonClassName } from '@/components/ui/buttonClassName';
import type { DataTableColumn } from '@/components/ui/dataTableTypes';
import { HaulingTripRail } from '@/features/market/HaulingTripRail';
import { formatIskCompact } from '@/lib/isk';
import { NewComponent } from './NewComponent';

const HUBS = ['Jita', 'Amarr', 'Dodixie', 'Rens', 'Hek'] as const;
type Hub = (typeof HUBS)[number];

interface Lot {
  name: string;
  units: number;
  m3: number;
  profit: number;
}

interface Leg {
  n: number;
  from: string;
  to: string;
  jumps: number;
  m3: number | null;
  items: number;
  profit: number | null;
  lots: Lot[];
}

const LOTS_AMARR_DODIXIE: Lot[] = [
  { name: 'Imperial Navy Heat Sink', units: 80, m3: 400, profit: 12_600_000 },
  { name: 'Scorch M', units: 30_000, m3: 300, profit: 10_900_000 },
  { name: 'Armor Thermal Coating II', units: 150, m3: 750, profit: 10_000_000 },
];

const LOTS_DODIXIE_HEK: Lot[] = [
  { name: 'Federation Navy Magnetic Field Stabilizer', units: 40, m3: 200, profit: 13_100_000 },
  { name: 'Void M', units: 25_000, m3: 250, profit: 10_400_000 },
];

const LOTS_JITA_AMARR: Lot[] = [
  { name: 'Caldari Navy Mjolnir Heavy Missile', units: 40_000, m3: 1_200, profit: 14_200_000 },
  { name: 'Ballistic Control System II', units: 120, m3: 600, profit: 9_800_000 },
  { name: 'Nanite Repair Paste', units: 9_000, m3: 90, profit: 6_100_000 },
  { name: 'Large Shield Extender II', units: 60, m3: 900, profit: 4_400_000 },
  { name: 'Mobile Tractor Unit', units: 25, m3: 2_500, profit: 3_900_000 },
];

function legs(start: string): Leg[] {
  const all: Leg[] = [
    { n: 1, from: start, to: 'Jita', jumps: 1, m3: null, items: 0, profit: null, lots: [] },
    {
      n: 2,
      from: 'Jita',
      to: 'Amarr',
      jumps: 45,
      m3: 58_000,
      items: 12,
      profit: 41_000_000,
      lots: LOTS_JITA_AMARR,
    },
    {
      n: 3,
      from: 'Amarr',
      to: 'Dodixie',
      jumps: 23,
      m3: 60_000,
      items: 9,
      profit: 33_500_000,
      lots: LOTS_AMARR_DODIXIE,
    },
    {
      n: 4,
      from: 'Dodixie',
      to: 'Hek',
      jumps: 13,
      m3: 40_000,
      items: 5,
      profit: 23_500_000,
      lots: LOTS_DODIXIE_HEK,
    },
    {
      n: 5,
      from: 'Hek',
      to: start,
      jumps: start === 'Jita' ? 21 : 20,
      m3: start === 'Jita' ? 22_000 : null,
      items: start === 'Jita' ? 4 : 0,
      profit: start === 'Jita' ? 11_200_000 : null,
      lots: [],
    },
  ];
  const fromHub = all.filter((leg) => leg.from !== leg.to);
  return fromHub.map((leg, i) => ({ ...leg, n: i + 1 }));
}

const columns: DataTableColumn<Leg>[] = [
  { id: 'n', header: 'Leg', width: '3rem', render: (l) => l.n },
  {
    id: 'route',
    header: 'Route',
    primary: true,
    render: (l) => (
      <span>
        {l.from} → {l.to}
      </span>
    ),
  },
  { id: 'jumps', header: 'Jumps', align: 'right', render: (l) => l.jumps },
  {
    id: 'cargo',
    header: 'Cargo',
    align: 'right',
    render: (l) =>
      l.m3 === null ? (
        <span className="text-text-dim">empty</span>
      ) : (
        `${l.m3.toLocaleString('en-US')} m³ · ${l.items} items`
      ),
  },
  {
    id: 'profit',
    header: 'Profit',
    align: 'right',
    cardCorner: true,
    render: (l) =>
      l.profit === null ? (
        <span className="text-text-dim">—</span>
      ) : (
        <span className="text-success">{formatIskCompact(l.profit)}</span>
      ),
  },
];

function totals(rows: Leg[]) {
  const jumps = rows.reduce((s, l) => s + l.jumps, 0);
  const profit = rows.reduce((s, l) => s + (l.profit ?? 0), 0);
  return { jumps, profit, perJump: profit / jumps };
}

function ShapeAndHubs({ hubs, onToggle }: { hubs: Set<Hub>; onToggle: (hub: Hub) => void }) {
  const [shape, setShape] = useState('loop');
  return (
    <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
      <NewComponent name="Trip shape switch + hub chips">
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            label="Trip shape"
            size="sm"
            value={shape}
            onChange={setShape}
            options={[
              { value: 'one', label: 'One way' },
              { value: 'loop', label: 'Loop' },
            ]}
          />
          <div role="group" aria-label="Hubs" className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm text-text-dim">Hubs</span>
            {HUBS.map((hub) => (
              <FilterChip
                key={hub}
                label={hub}
                selected={hubs.has(hub)}
                onToggle={() => onToggle(hub)}
              />
            ))}
          </div>
        </div>
      </NewComponent>
      <Select value="all">
        <SelectTrigger size="sm" aria-label="Category">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Everything</SelectItem>
        </SelectContent>
      </Select>
      <Select value="list">
        <SelectTrigger size="sm" aria-label="Mode">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="list">Sell order</SelectItem>
          <SelectItem value="instant">Sell now</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

function LoopHeadline({ rows, startNote }: { rows: Leg[]; startNote: string }) {
  const { jumps, profit, perJump } = totals(rows);
  return (
    <div className="flex flex-col gap-1 border-t border-line px-3 py-3">
      <p className="text-sm text-text-dim">{startNote}</p>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-sm text-text-dim">Best order of these hubs</span>
        <span className="text-xl font-semibold tabular-nums">
          {formatIskCompact(perJump)} ISK/jump
        </span>
        <span className="tabular-nums">
          <span className="text-success">{formatIskCompact(profit)}</span> profit · {jumps} jumps
        </span>
      </div>
      <p className="text-sm text-text-dim">
        At each hub you sell everything, then buy for the next leg. Max spend covers the whole loop.
      </p>
    </div>
  );
}

function LegTable({
  rows,
  selected,
  onSelect,
}: {
  rows: Leg[];
  selected: number;
  onSelect: (n: number) => void;
}) {
  return (
    <NewComponent name="Loop leg list">
      <DataTable
        label="Loop legs"
        columns={columns}
        rows={rows}
        rowKey={(l) => l.n}
        selectedRowKey={selected}
        rowClickable={(l) => l.profit !== null}
        onRowClick={(l) => onSelect(l.n)}
      />
    </NewComponent>
  );
}

function LegTableExpanding({ rows, open }: { rows: Leg[]; open: number }) {
  return (
    <NewComponent name="Loop leg list (rows open in place)">
      <DataTable
        label="Loop legs"
        columns={columns}
        rows={rows}
        rowKey={(l) => l.n}
        rowClickable={(l) => l.profit !== null}
        expandableRow={{
          renderDetail: (l) => (l.lots.length > 0 ? <LegItems leg={l} /> : null),
          trigger: 'row',
          toggleLabel: (l) => `Items for leg ${l.n}`,
          initialKey: open,
        }}
      />
    </NewComponent>
  );
}

function FlyLink() {
  return (
    <div className="flex justify-end border-t border-line px-3 py-2.5">
      <a
        href="/travel/route?from=30000144&stops=30000142:60003760,30002187:60008494,30002659:60011866,30002053:60005686&ret=1"
        className={buttonClassName({ variant: 'primary', size: 'sm' })}
      >
        Fly in Route Safety
      </a>
    </div>
  );
}

function LotList({ lots }: { lots: Lot[] }) {
  return (
    <ul className="flex flex-col divide-y divide-line text-sm">
      {lots.map((lot) => (
        <li key={lot.name} className="flex items-baseline gap-2 py-1.5 tabular-nums">
          <span className="min-w-0 flex-1 truncate">{lot.name}</span>
          <span className="text-text-dim">{lot.units.toLocaleString('en-US')}</span>
          <span className="text-success">{formatIskCompact(lot.profit)}</span>
        </li>
      ))}
    </ul>
  );
}

function CopyMultibuy() {
  return (
    <Button variant="ghost" size="sm">
      Copy multibuy
    </Button>
  );
}

function LegItems({ leg }: { leg: Leg }) {
  return (
    <div className="flex flex-col gap-2 py-1">
      <p className="text-sm text-text-dim">
        Buy at {leg.from}, sell at {leg.to}.
      </p>
      <LotList lots={leg.lots} />
      <div>
        <CopyMultibuy />
      </div>
    </div>
  );
}

function LegRail({ leg }: { leg: Leg }) {
  return (
    <HaulingTripRail
      detail={null}
      onBack={() => {}}
      trip={
        <div className="flex flex-col gap-2 text-sm">
          <p className="font-semibold">
            Leg {leg.n}: {leg.from} → {leg.to}
          </p>
          <p className="text-text-dim">
            Today's Trip Plan for this lane, unchanged: lots, limits, Copy multibuy.
          </p>
          <LotList lots={leg.lots} />
        </div>
      }
      footer={<CopyMultibuy />}
    />
  );
}

function Frame({
  start = 'Perimeter',
  startNote = 'Start: Perimeter (your location)',
  loading = false,
  rail = true,
  expand = false,
}: {
  start?: string;
  startNote?: string;
  loading?: boolean;
  rail?: boolean;
  expand?: boolean;
}) {
  const [hubs, setHubs] = useState<Set<Hub>>(new Set(['Jita', 'Amarr', 'Dodixie', 'Hek']));
  const [selected, setSelected] = useState(start === 'Jita' ? 1 : 2);
  const rows = legs(start);
  const toggle = (hub: Hub) =>
    setHubs((current) => {
      const next = new Set(current);
      if (next.has(hub)) next.delete(hub);
      else next.add(hub);
      return next;
    });
  const lanes = hubs.size * (hubs.size - 1);
  return (
    <div
      className={`mx-auto grid max-w-page gap-3 p-4 ${expand ? '' : 'lg:grid-cols-[minmax(0,1fr)_20rem]'}`}
    >
      <Panel padded={false}>
        <ShapeAndHubs hubs={hubs} onToggle={toggle} />
        {hubs.size < 2 ? (
          <p className="border-t border-line px-3 py-4 text-sm text-text-dim">
            Pick at least two hubs to plan a loop.
          </p>
        ) : loading ? (
          <NewComponent name="Lane scan progress">
            <div className="flex flex-col gap-2 border-t border-line px-3 py-4">
              <p className="text-sm">
                Scanning lanes: {Math.min(7, lanes)} of {lanes} (Dodixie → Amarr now)
              </p>
              <ProgressBar label="Lanes scanned" value={Math.min(7, lanes)} max={lanes} />
            </div>
          </NewComponent>
        ) : (
          <>
            <NewComponent name="Loop headline">
              <LoopHeadline rows={rows} startNote={startNote} />
            </NewComponent>
            {expand ? (
              <LegTableExpanding rows={rows} open={selected} />
            ) : (
              <LegTable rows={rows} selected={selected} onSelect={setSelected} />
            )}
            <FlyLink />
          </>
        )}
      </Panel>
      {rail && !loading && !expand && hubs.size >= 2 && (
        <div className="hidden lg:block">
          <LegRail leg={rows.find((l) => l.n === selected) ?? rows[0]} />
        </div>
      )}
    </div>
  );
}

const meta = {
  title: 'mockups/HaulingLoop',
  tags: ['!manifest'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Loop: Story = { render: () => <Frame /> };

export const LoopPhone: Story = {
  globals: { viewport: { value: 'mobile1', isRotated: false } },
  render: () => <Frame rail={false} />,
};

export const Loading: Story = { render: () => <Frame loading /> };

export const NoLocation: Story = {
  render: () => (
    <Frame
      start="Jita"
      startNote="Start: Jita. Your location is unknown, so the loop starts and ends at the first hub."
    />
  ),
};

export const LoopRowsOpenInPlace: Story = { render: () => <Frame expand /> };

export const LoopRowsOpenInPlacePhone: Story = {
  globals: { viewport: { value: 'mobile1', isRotated: false } },
  render: () => <Frame expand />,
};
