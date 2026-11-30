import type { ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { stationPriceKey } from '@/features/market/stationPriceKey';
import { Widget } from './Widget';
import { buildView, allKindIds, ensureBuilders } from './data/models';
import type { MarketTrendSeries } from './data/marketTrendLoader';
import type { BuildContext, Feeds } from './data/types';
import { GRID_GAP, flexRule } from './gridStyle';
import type { WidgetSize } from './kinds';

const meta = {
  title: 'overview/MarketWidgets',
  parameters: { layout: 'fullscreen' },
  loaders: [() => ensureBuilders(allKindIds())],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const NOW = Date.UTC(2026, 10, 29, 8, 0);
const JITA = 60003760;
const AMARR = 60008494;
const EFA = 60012724;

const ITEMS: [number, string, number, number, number, boolean][] = [
  [1, 'Tengu', 412_500_000, 410_900_000, JITA, false],
  [2, 'Large Skill Injector', 781_000_000, 781_000_000, JITA, false],
  [3, 'Nanite Repair Paste', 13_400, 12_600, AMARR, false],
  [4, 'Helium Fuel Block', 18_000, 18_000, AMARR, false],
  [5, 'Hornet EC-300', 7_000, 7_400, EFA, true],
  [6, 'Mobile Depot', 940_000, 940_000, JITA, false],
  [7, 'Tritanium', 4.1, 4.05, EFA, true],
  [8, 'Hobgoblin I', 6_500, 6_500, AMARR, false],
];

const esiOrder = ([id, , price, , location, buy]: (typeof ITEMS)[number]) => ({
  order_id: id,
  type_id: 100 + id,
  region_id: 10000002,
  location_id: location,
  is_buy_order: buy,
  is_corporation: false,
  price,
  volume_remain: 10,
  volume_total: 20,
  issued: new Date(NOW - 5 * DAY_MS).toISOString(),
  duration: 30,
  range: 'station',
});

const ordersFeeds = (): Feeds =>
  ({
    orders: {
      loading: false,
      error: false,
      data: {
        openOrders: {
          entries: [
            {
              characterId: 91,
              characterName: 'Kestrel Vane',
              orders: ITEMS.slice(0, 5).map(esiOrder),
              fetchedAt: NOW,
              fromCache: false,
              needsReauth: false,
            },
            {
              characterId: 92,
              characterName: 'Orsa Tellemar',
              orders: ITEMS.slice(5).map(esiOrder),
              fetchedAt: NOW,
              fromCache: false,
              needsReauth: false,
            },
          ],
          skipped: [],
        },
        typeNames: new Map(ITEMS.map(([id, name]) => [100 + id, name])),
        npcStations: new Map([
          [JITA, { name: 'Jita IV - Moon 4 - Caldari Navy Assembly Plant', systemId: 30000142 }],
          [AMARR, { name: 'Amarr VIII (Oris) - Emperor Family Academy', systemId: 30002187 }],
          [EFA, { name: 'Efa VI - Moon 2 - Amarr Navy Assembly Plant', systemId: 30004973 }],
        ]),
        stationsLoaded: true,
        stationPrices: new Map(
          ITEMS.map(([id, , , best, location, buy]) => [
            stationPriceKey(location, 100 + id),
            {
              sellMin: buy ? null : best,
              buyMax: buy ? best : null,
              sellVolume: 100,
              buyVolume: 100,
            },
          ])
        ),
        costBases: new Map(),
        walletBasisGaps: new Map(),
        problemSamples: new Map(),
        skillsByCharacter: new Map(),
        standingsByOrder: new Map(),
        now: NOW,
      },
    },
  }) as unknown as Feeds;

const priceWatchFeeds = (): Feeds => ({
  priceAlerts: {
    loading: false,
    error: false,
    data: {
      checkedAt: NOW,
      alerts: [
        {
          typeId: 44992,
          name: 'PLEX',
          direction: 'below',
          targetPrice: 4_800_000,
          price: 4_950_000,
          crossed: false,
          vs90d: -0.02,
        },
        {
          typeId: 40520,
          name: 'Large Skill Injector',
          direction: 'above',
          targetPrice: 760_000_000,
          price: 781_000_000,
          crossed: true,
          vs90d: 0.04,
        },
        {
          typeId: 34,
          name: 'Tritanium',
          direction: 'below',
          targetPrice: 3.6,
          price: 4.1,
          crossed: false,
          vs90d: 0.01,
        },
        {
          typeId: 16274,
          name: 'Helium Isotopes',
          direction: 'above',
          targetPrice: 900,
          price: 610,
          crossed: false,
          vs90d: null,
        },
        {
          typeId: 11399,
          name: 'Morphite',
          direction: 'below',
          targetPrice: 9_000,
          price: 9_250,
          crossed: false,
          vs90d: 0.12,
        },
      ],
    },
  },
});

const TREND: [number, string, number, number][] = [
  [44992, 'PLEX', 4_900_000, 0.004],
  [40520, 'Large Skill Injector', 780_000_000, -0.006],
  [34, 'Tritanium', 4.1, 0.012],
  [35, 'Pyerite', 9.2, -0.003],
  [36, 'Mexallon', 62, 0.008],
  [37, 'Isogen', 120, -0.01],
];

const day = (n: number) => new Date(NOW - n * DAY_MS).toISOString().slice(0, 10);

const trendLine = ([typeId, name, base, drift]: (typeof TREND)[number], i: number) => {
  const hubId = typeId === 44992 ? null : 'jita';
  const series: MarketTrendSeries = {
    key: `${typeId}@${hubId ?? 'global'}`,
    typeId,
    hubId,
    name,
    points: Array.from({ length: 31 }, (_, d) => ({
      date: day(30 - d),
      average: base * (1 + drift * d + 0.02 * Math.sin(d / 2 + i)),
      highest: base,
      lowest: base,
      volume: 1_000 + d * 10,
      orderCount: 100,
    })),
    to: `/market/browser?type=${typeId}`,
    fromCache: false,
    failed: false,
  };
  return series;
};

const trendFeeds = (): Feeds => {
  const lines = TREND.map(trendLine);
  return {
    marketTrend: {
      loading: false,
      error: false,
      data: {
        quickbar: TREND.map(([typeId, name]) => ({ typeId, name })),
        defaultHubId: 'jita',
        globalTypeIds: [44992],
        series: Object.fromEntries(lines.map((line) => [line.key, line])),
        fetchedAt: new Date(NOW - HOUR_MS),
      },
    },
  };
};

function Board({
  kind,
  feeds,
  scopeAll,
  sizes = ['S', 'M', 'L', 'F'],
}: {
  kind: string;
  feeds: () => Feeds;
  scopeAll: boolean;
  sizes?: WidgetSize[];
}): ReactNode {
  const { t } = useTranslation();
  const built = buildView(kind, feeds(), {
    t,
    now: NOW,
    zone: 'UTC',
    range: 30,
    activeCharacterId: 91,
    scopeAll,
    notTrainingAlert: false,
  } as BuildContext);
  return (
    <div className="mx-auto grid max-w-page gap-3 px-4 pt-3 pb-8">
      <PageHeader title="Overview" meta={scopeAll ? 'All characters' : 'Kestrel Vane'} />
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
                showOnPhone: true,
              }}
              previewView={built}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export const OrdersAllCharacters: Story = {
  render: () => <Board kind="orders" feeds={ordersFeeds} scopeAll />,
};
export const OrdersOneCharacter: Story = {
  render: () => <Board kind="orders" feeds={ordersFeeds} scopeAll={false} />,
};
export const PriceWatchEverySize: Story = {
  render: () => <Board kind="priceWatch" feeds={priceWatchFeeds} scopeAll={false} />,
};
export const MarketTrendEverySize: Story = {
  render: () => <Board kind="marketTrend" feeds={trendFeeds} scopeAll={false} />,
};
