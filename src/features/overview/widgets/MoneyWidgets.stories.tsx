import type { ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui';
import { shiftUtcDate, utcDay } from '@/engine/localDay';
import type { WalletJournalEntry } from '@/esi/endpoints';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { Widget } from './Widget';
import { buildView, allKindIds, ensureBuilders } from './data/models';
import type { MiningYieldDay, NetWorthCharacter } from './data/kindLoaders';
import type { BuildContext, Feeds } from './data/types';
import { GRID_GAP, flexRule } from './gridStyle';
import type { WidgetSize } from './kinds';
import { RATTING_NOW, rattingFeed } from './rattingSample';

const meta = {
  title: 'overview/MoneyWidgets',
  parameters: { layout: 'fullscreen' },
  loaders: [() => ensureBuilders(allKindIds())],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const NOW = Date.UTC(2026, 10, 29, 18, 0);
const TODAY = utcDay(NOW);
const DAYS = 30 as const;
const ok = <T,>(data: T) => ({ data, error: false, loading: false });
const wobble = (i: number, seed: number) => ((i * seed) % 17) / 17;

const JOURNAL_DAY: readonly { ref: string; amount: (i: number) => number }[] = [
  { ref: 'bounty_prizes', amount: (i) => (i % 7 < 5 ? (18 + wobble(i, 53) * 30) * 1e6 : 0) },
  { ref: 'market_transaction', amount: (i) => (i % 3 === 0 ? (40 + wobble(i, 31) * 70) * 1e6 : 0) },
  { ref: 'market_escrow', amount: (i) => (i % 9 === 4 ? -(160 + wobble(i, 7) * 90) * 1e6 : 0) },
  { ref: 'brokers_fee', amount: (i) => (i % 3 === 0 ? -(2 + wobble(i, 11) * 3) * 1e6 : 0) },
  { ref: 'transaction_tax', amount: (i) => (i % 3 === 0 ? -(1 + wobble(i, 13) * 2) * 1e6 : 0) },
  { ref: 'contract_reward', amount: (i) => (i % 10 === 2 ? 55e6 : 0) },
  { ref: 'industry_job_tax', amount: (i) => (i % 4 === 1 ? -(6 + wobble(i, 19) * 8) * 1e6 : 0) },
  { ref: 'planetary_export_tax', amount: (i) => (i % 5 === 3 ? -4e6 : 0) },
  { ref: 'skill_purchase', amount: (i) => (i === 12 ? -180e6 : 0) },
];

const BALANCE = 2_840_000_000;

function journal(days: number = DAYS): WalletJournalEntry[] {
  const out: WalletJournalEntry[] = [];
  for (let age = days - 1; age >= 0; age--) {
    const i = days - 1 - age;
    JOURNAL_DAY.forEach(({ ref, amount }, k) => {
      const value = Math.round(amount(i));
      if (value === 0) return;
      out.push({
        id: i * 100 + k,
        date: new Date(NOW - age * DAY_MS - (JOURNAL_DAY.length - k) * HOUR_MS).toISOString(),
        ref_type: ref,
        description: '',
        amount: value,
      });
    });
  }
  const net = out.reduce((sum, e) => sum + (e.amount ?? 0), 0);
  let balance = BALANCE - net;
  for (const entry of out) {
    balance += entry.amount ?? 0;
    entry.balance = balance;
  }
  return out;
}

const JOURNAL = journal();

const walletFeeds: Feeds = {
  wallet: ok({
    result: { data: BALANCE, fetchedAt: new Date(NOW), fromCache: false, truncated: false },
    needsReauth: false,
  }),
  journal: ok({
    result: { data: JOURNAL, fetchedAt: new Date(NOW), fromCache: false, truncated: false },
    needsReauth: false,
  }),
};

const QUARTER = 90 as const;

const quarterFlowFeeds: Feeds = {
  journalAll: ok({
    result: {
      data: journal(QUARTER),
      fetchedAt: new Date(NOW),
      fromCache: false,
      truncated: false,
    },
    needsReauth: false,
  }),
};

const shortWalletFeeds: Feeds = {
  ...walletFeeds,
  journal: ok({
    result: {
      data: JOURNAL.filter((e) => Date.parse(e.date) > NOW - 12 * DAY_MS),
      fetchedAt: new Date(NOW),
      fromCache: false,
      truncated: false,
    },
    needsReauth: false,
  }),
};

const layersOn = (i: number) => ({
  isk: 2.4e9 + i * 14e6,
  assets: 9.1e9 + i * 22e6 + wobble(i, 7) * 120e6,
  escrow: 0.35e9,
  sellOrders: 1.6e9 - i * 9e6 + wobble(i, 11) * 80e6,
  contracts: 0.18e9,
});

const netWorthCharacter = (characterId: number, scale: number): NetWorthCharacter => {
  const history = Array.from({ length: DAYS }, (_, i) => {
    const layers = layersOn(i);
    return {
      day: shiftUtcDate(TODAY, i - (DAYS - 1)),
      layers: Object.fromEntries(
        Object.entries(layers).map(([key, value]) => [key, value * scale])
      ) as typeof layers,
    };
  });
  return {
    characterId,
    day: TODAY,
    covered: true,
    layers: history[history.length - 1]!.layers,
    history,
  };
};

const STATIONS: {
  id: number;
  kind: 'station' | 'structure' | 'space';
  share: number;
  name: string | null;
}[] = [
  {
    id: 60003760,
    kind: 'station',
    share: 0.41,
    name: 'Jita IV - Moon 4 - Caldari Navy Assembly Plant',
  },
  {
    id: 1035466617946,
    kind: 'structure',
    share: 0.22,
    name: 'K-6K16 - Staging Keepstar',
  },
  {
    id: 60008494,
    kind: 'station',
    share: 0.11,
    name: 'Amarr VIII (Oris) - Emperor Family Academy',
  },
  {
    id: 1022734985679,
    kind: 'structure',
    share: 0.08,
    name: 'Perimeter - Tranquility Trading Tower',
  },
  {
    id: 60011866,
    kind: 'station',
    share: 0.05,
    name: 'Dodixie IX - Moon 20 - Federation Navy Assembly Plant',
  },
  { id: 30000142, kind: 'space', share: 0.04, name: null },
  { id: 60004588, kind: 'station', share: 0.035, name: 'Rens VI - Moon 8 - Brutor Tribe Treasury' },
  {
    id: 60005686,
    kind: 'station',
    share: 0.03,
    name: 'Hek VIII - Moon 12 - Boundless Creation Factory',
  },
  {
    id: 60015073,
    kind: 'station',
    share: 0.025,
    name: 'Efa VII - Moon 1 - Ammatar Consulate Bureau',
  },
];

const withStations = (character: NetWorthCharacter): NetWorthCharacter => ({
  ...character,
  locations: STATIONS.map(({ share, ...place }) => ({
    ...place,
    value: Math.round(character.layers.assets * share),
  })),
});

const ORES = [
  { typeId: 1, name: 'Hemorphite', isk: 10.4e6, units: 900 },
  { typeId: 2, name: 'Kernite', isk: 9.0e6, units: 6400 },
  { typeId: 3, name: 'Jaspet', isk: 6.3e6, units: 2100 },
  { typeId: 4, name: 'Omber', isk: 4.3e6, units: 7800 },
  { typeId: 5, name: 'Pyroxeres', isk: 2.0e6, units: 9100 },
  { typeId: 6, name: 'Plagioclase', isk: 1.3e6, units: 5200 },
  { typeId: 7, name: 'Scordite', isk: 0.8e6, units: 7700 },
  { typeId: 8, name: 'Veldspar', isk: 0.5e6, units: 9900 },
  { typeId: 9, name: 'Dark Ochre', isk: 0.3e6, units: 120 },
];

const MINERS = [
  { characterId: 91, name: 'Mirae Hask', share: 1 },
  { characterId: 92, name: 'Ivo Brask', share: 0.45 },
  { characterId: 93, name: 'Orsa Tellemar', share: 0.25 },
];

function miningRows(miners: typeof MINERS): MiningYieldDay[] {
  return miners.flatMap(({ characterId, share }, m) =>
    Array.from({ length: DAYS }, (_, i) => i).flatMap((i) => {
      if ((i + m) % 7 === 6) return [];
      const day = 0.6 + wobble(i + m, 29);
      const ores = ORES.filter((_, k) => (k + m + i) % 3 !== 0).map((ore) => ({
        typeId: ore.typeId,
        isk: Math.round(ore.isk * share * day),
        units: Math.round(ore.units * share * day),
      }));
      return [
        {
          characterId,
          date: shiftUtcDate(TODAY, i - (DAYS - 1)),
          isk: ores.reduce((sum, ore) => sum + ore.isk, 0),
          ores,
        },
      ];
    })
  );
}

const miningFeeds = (miners: typeof MINERS): Feeds => ({
  miningYield: ok({
    rows: miningRows(miners),
    typeNames: new Map(ORES.map((ore) => [ore.typeId, ore.name])),
    characterNames: new Map(miners.map((m) => [m.characterId, m.name])),
    trackedIds: miners.map((m) => m.characterId),
    reauthIds: [],
    oldestSaved: shiftUtcDate(TODAY, -120),
    fetchedAt: new Date(NOW),
  }),
});

function Board({
  kind,
  feeds,
  scopeAll = false,
  sizes = ['S', 'M', 'L', 'F'],
  range = DAYS,
  show,
  now = NOW,
}: {
  kind: string;
  feeds: Feeds;
  scopeAll?: boolean;
  sizes?: WidgetSize[];
  range?: BuildContext['range'];
  show?: BuildContext['show'];
  now?: number;
}): ReactNode {
  const { t } = useTranslation();
  const ctx: BuildContext = {
    t,
    now,
    zone: 'UTC',
    range,
    show,
    activeCharacterId: 91,
    scopeAll,
    notTrainingAlert: false,
  };
  const built = buildView(kind, feeds, ctx);
  return (
    <div className="mx-auto grid max-w-page gap-3 px-4 pt-3 pb-8">
      <PageHeader title="Overview" meta={scopeAll ? 'All characters' : 'Mirae Hask'} />
      <div className="flex flex-wrap items-start" style={{ gap: GRID_GAP }}>
        {sizes.map((size) => (
          <div key={size} style={flexRule(size, false)}>
            <Widget
              widget={{
                id: size,
                kind,
                size,
                view: 'chart',
                scope: scopeAll ? 'all' : 'header',
              }}
              previewView={built}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export const WalletEverySize: Story = {
  render: () => <Board kind="wallet" feeds={walletFeeds} />,
};
export const WalletFlowNinetyDays: Story = {
  render: () => (
    <Board
      kind="wallet"
      feeds={quarterFlowFeeds}
      scopeAll
      range={QUARTER}
      show="flow"
      sizes={['F']}
    />
  ),
};
export const WalletShortJournal: Story = {
  render: () => <Board kind="wallet" feeds={shortWalletFeeds} sizes={['L', 'F']} />,
};
export const NetWorthEverySize: Story = {
  render: () => (
    <Board
      kind="netWorth"
      feeds={{ netWorth: ok({ characters: [withStations(netWorthCharacter(91, 1))] }) }}
    />
  ),
};
export const NetWorthStationsFromThisDevice: Story = {
  render: () => (
    <Board
      kind="netWorth"
      feeds={{
        netWorth: ok({
          characters: [
            {
              ...withStations(netWorthCharacter(91, 1)),
              locationsAt: Date.UTC(2026, 10, 28, 14, 30),
            },
          ],
        }),
      }}
      sizes={['F']}
    />
  ),
};
export const NetWorthSavedBeforeStations: Story = {
  render: () => (
    <Board
      kind="netWorth"
      feeds={{ netWorth: ok({ characters: [netWorthCharacter(91, 1)] }) }}
      sizes={['L', 'F']}
    />
  ),
};
export const MiningYieldEverySize: Story = {
  render: () => <Board kind="miningYield" feeds={miningFeeds(MINERS.slice(0, 1))} />,
};
export const MiningYieldAllCharacters: Story = {
  render: () => (
    <Board kind="miningYield" feeds={miningFeeds(MINERS)} scopeAll sizes={['L', 'F']} />
  ),
};

const LP_CORPS: readonly [number, string, number][] = [
  [1000125, 'Sisters of EVE', 412_000],
  [1000180, 'Federal Navy Academy', 186_500],
  [1000051, 'Republic Fleet', 92_300],
  [1000084, 'Amarr Navy', 41_800],
  [1000035, 'Caldari Navy', 12_600],
  [1000166, 'Inner Zone Shipping', 2_150],
];

export const LpEverySize: Story = {
  render: () => (
    <Board
      kind="lp"
      feeds={{
        lp: ok({
          entries: LP_CORPS.map(([corporationId, name, points]) => ({
            corporationId,
            name,
            points,
          })),
          everMarks: 0,
          needsReauth: false,
          fetchedAt: new Date(NOW),
        }),
      }}
    />
  ),
};

const rattingFeeds = (): Feeds => ({ ratting: ok(rattingFeed()) });

export const RattingEverySize: Story = {
  render: () => <Board kind="ratting" feeds={rattingFeeds()} now={RATTING_NOW} />,
};
