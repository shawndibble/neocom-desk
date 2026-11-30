import type { ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui';
import type { CorporationOrder } from '@/esi/endpoints';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { Widget } from './Widget';
import { corpAssets } from './data/corpAssetsModels';
import { corpCashFlow, corpIncome, corpWallet } from './data/corpMoneyModels';
import { corpOrders } from './data/corpOrdersModels';
import type {
  CorpAssetsFeed,
  CorpFeedBase,
  CorpJournalLine,
  CorpOrdersFeed,
  CorpWalletFeed,
} from './data/corpFeeds';
import type { NamedAssetLocation } from './data/assetLocationNames';
import type { Builder } from './data/builderKit';
import type { BuildContext, Feeds } from './data/types';
import { GRID_GAP, flexRule } from './gridStyle';
import type { WidgetShow, WidgetSize } from './kinds';

const meta = {
  title: 'overview/CorpMoneyWidgets',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const NOW = Date.UTC(2026, 10, 29, 18, 0);
const DAYS = 30;
const ok = <T,>(data: T) => ({ data, error: false, loading: false });
const wobble = (i: number, seed: number) => ((i * seed) % 17) / 17;

const base: CorpFeedBase = {
  readable: true,
  needsReauth: false,
  fetchedAt: new Date(NOW - 12 * 60_000),
  fromCache: false,
};

const JOURNAL_DAY: readonly { ref: string; amount: (i: number) => number }[] = [
  { ref: 'bounty_prizes', amount: (i) => (40 + wobble(i, 53) * 60) * 1e6 },
  { ref: 'planetary_export_tax', amount: (i) => (i % 2 === 0 ? (8 + wobble(i, 7) * 6) * 1e6 : 0) },
  { ref: 'market_transaction', amount: (i) => (i % 4 === 1 ? (90 + wobble(i, 31) * 80) * 1e6 : 0) },
  { ref: 'office_rental_fee', amount: (i) => (i % 15 === 3 ? -120e6 : 0) },
  { ref: 'brokers_fee', amount: (i) => (i % 4 === 1 ? -(4 + wobble(i, 11) * 4) * 1e6 : 0) },
  {
    ref: 'corporation_account_withdrawal',
    amount: (i) => (i % 7 === 5 ? -(220 + wobble(i, 13) * 160) * 1e6 : 0),
  },
  { ref: 'industry_job_tax', amount: (i) => (i % 3 === 2 ? -(9 + wobble(i, 19) * 9) * 1e6 : 0) },
];

const MASTER_BALANCE = 4_620_000_000;

function corpJournal(days: number): CorpJournalLine[] {
  const out: CorpJournalLine[] = [];
  for (let age = days - 1; age >= 0; age--) {
    const i = days - 1 - age;
    JOURNAL_DAY.forEach(({ ref, amount }, k) => {
      const value = Math.round(amount(i));
      if (value === 0) return;
      out.push({
        atMs: NOW - age * DAY_MS - (JOURNAL_DAY.length - k) * HOUR_MS,
        amount: value,
        refType: ref,
        id: i * 100 + k,
      });
    });
  }
  let balance = MASTER_BALANCE - out.reduce((sum, line) => sum + line.amount, 0);
  return out.map((line) => {
    balance += line.amount;
    return { ...line, balance };
  });
}

const wallet = (journal: CorpJournalLine[]): Feeds => ({
  corpWallet: ok<CorpWalletFeed>({
    ...base,
    divisions: [
      { division: 1, name: 'Master Wallet', balance: MASTER_BALANCE },
      { division: 2, name: 'SRP', balance: 1_150_000_000 },
      { division: 3, name: 'Logistics', balance: 380_000_000 },
    ],
    journalDivision: 1,
    journal,
  }),
});

const PLACES: NamedAssetLocation[] = [
  { id: 1035466617946, kind: 'structure', value: 48.2e9, name: 'K-6K16 - Staging Keepstar' },
  {
    id: 60003760,
    kind: 'station',
    value: 21.7e9,
    name: 'Jita IV - Moon 4 - Caldari Navy Assembly Plant',
  },
  { id: 1022734985679, kind: 'structure', value: 9.4e9, name: 'Efa - Ashen Fortizar' },
  {
    id: 60008494,
    kind: 'station',
    value: 6.1e9,
    name: 'Amarr VIII (Oris) - Emperor Family Academy',
  },
  { id: 1031058135975, kind: 'structure', value: 3.3e9, name: null },
  { id: 30002813, kind: 'space', value: 2.6e9, name: null },
  {
    id: 60011866,
    kind: 'station',
    value: 1.4e9,
    name: 'Dodixie IX - Moon 20 - Federation Navy Assembly Plant',
  },
  { id: 60004588, kind: 'station', value: 0.9e9, name: 'Rens VI - Moon 8 - Brutor Tribe Treasury' },
  {
    id: 60015073,
    kind: 'station',
    value: 0.6e9,
    name: 'Efa VII - Moon 1 - Ammatar Consulate Bureau',
  },
  { id: 0, kind: 'other', value: 0.4e9, name: null },
];

const assets: Feeds = {
  corpAssets: ok<CorpAssetsFeed>({
    ...base,
    corporationId: 98000001,
    truncated: false,
    summary: {
      assetSafety: { stacks: 3, value: 640e6 },
      impounded: { stacks: 0, value: 0 },
      deliveries: { stacks: 5 },
      totalStacks: 1840,
      usableByType: new Map(),
    },
    locations: PLACES,
  }),
  corpStockTargets: ok({}),
};

const assetsWith = (over: Partial<CorpAssetsFeed>): Feeds => ({
  ...assets,
  corpAssets: ok<CorpAssetsFeed>({ ...assets.corpAssets!.data!, ...over }),
});

const JITA = 60003760;
const AMARR = 60008494;
const DODIXIE = 60011866;

const ITEMS: readonly [number, string, number, number][] = [
  [34, 'Tritanium', 4.1, JITA],
  [35, 'Pyerite', 9.8, JITA],
  [36, 'Mexallon', 62, JITA],
  [11399, 'Morphite', 18_400, AMARR],
  [16272, 'Heavy Water', 590, AMARR],
  [2048, 'Damage Control II', 410_000, DODIXIE],
  [12058, 'Medium Shield Extender II', 1_480_000, JITA],
  [3530, 'Antimatter Charge M', 92, DODIXIE],
];

const best: Record<number, number> = {
  34: 3.95,
  35: 9.8,
  36: 58,
  11399: 18_100,
  16272: 590,
  2048: 395_000,
  12058: 1_480_000,
  3530: 88,
};

const order = (
  [typeId, , price, station]: (typeof ITEMS)[number],
  i: number
): CorporationOrder => ({
  order_id: 1000 + i,
  type_id: typeId,
  region_id: 10000002,
  location_id: station,
  is_buy_order: i === 4,
  issued_by: 7,
  price,
  volume_remain: 40_000,
  volume_total: 60_000,
  issued: new Date(NOW - (i + 1) * DAY_MS).toISOString(),
  duration: 90,
  range: 'station',
  ...(i === 4 && { escrow: price * 40_000 }),
});

const orders: Feeds = {
  corpOrders: ok<CorpOrdersFeed>({
    ...base,
    orders: ITEMS.map(order),
    typeNames: new Map(ITEMS.map(([id, name]) => [id, name])),
    stationNames: new Map([
      [JITA, 'Jita IV - Moon 4 - Caldari Navy Assembly Plant'],
      [AMARR, 'Amarr VIII (Oris) - Emperor Family Academy'],
      [DODIXIE, 'Dodixie IX - Moon 20 - Federation Navy Assembly Plant'],
    ]),
    stationPrices: new Map(
      ITEMS.map(([id, , , station], i) => [
        `${station}:${id}`,
        i === 4
          ? { sellMin: 640, buyMax: 600, sellVolume: 1e6, buyVolume: 1e6 }
          : { sellMin: best[id]!, buyMax: best[id]! * 0.8, sellVolume: 1e6, buyVolume: 1e6 },
      ])
    ),
    issuerNames: new Map([[7, 'Tamsin Varro']]),
  }),
};

function Board({
  kind,
  build,
  feeds,
  show,
  sizes = ['S', 'M', 'L', 'F'],
}: {
  kind: string;
  build: Builder;
  feeds: Feeds;
  show?: WidgetShow;
  sizes?: WidgetSize[];
}): ReactNode {
  const { t } = useTranslation();
  const ctx: BuildContext = {
    t,
    now: NOW,
    zone: 'UTC',
    range: DAYS,
    activeCharacterId: 91,
    scopeAll: false,
    notTrainingAlert: false,
    show,
  };
  const built = build(feeds, ctx);
  return (
    <div className="mx-auto grid max-w-page gap-3 px-4 pt-3 pb-8">
      <PageHeader title="Corp Board" meta="Ashen Vanguard" />
      <div className="flex flex-wrap items-start" style={{ gap: GRID_GAP }}>
        {sizes.map((size) => (
          <div key={size} style={flexRule(size, false)}>
            <Widget
              widget={{
                id: size,
                kind,
                size,
                view: 'chart',
                scope: 'header',
                showOnPhone: true,
                ...(show && { show }),
              }}
              previewView={built}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export const CorpWalletDivisionsEverySize: Story = {
  render: () => <Board kind="corpWallet" build={corpWallet} feeds={wallet(corpJournal(DAYS))} />,
};
export const CorpWalletFlowEverySize: Story = {
  render: () => (
    <Board
      kind="corpWallet"
      build={corpCashFlow}
      feeds={wallet(corpJournal(DAYS * 2))}
      show="flow"
    />
  ),
};
export const CorpWalletSourcesEverySize: Story = {
  render: () => (
    <Board
      kind="corpWallet"
      build={corpIncome}
      feeds={wallet(corpJournal(DAYS * 2))}
      show="sources"
    />
  ),
};
export const CorpWalletFlowShortJournal: Story = {
  render: () => (
    <Board
      kind="corpWallet"
      build={corpCashFlow}
      feeds={wallet(corpJournal(12))}
      show="flow"
      sizes={['L', 'F']}
    />
  ),
};
export const CorpAssetsEverySize: Story = {
  render: () => <Board kind="corpAssets" build={corpAssets} feeds={assets} />,
};
export const CorpAssetsOnePlace: Story = {
  render: () => (
    <Board kind="corpAssets" build={corpAssets} feeds={assetsWith({ locations: [PLACES[0]!] })} />
  ),
};
export const CorpAssetsTruncated: Story = {
  render: () => (
    <Board kind="corpAssets" build={corpAssets} feeds={assetsWith({ truncated: true })} />
  ),
};
export const CorpOrdersEverySize: Story = {
  render: () => <Board kind="corpOrders" build={corpOrders} feeds={orders} />,
};
