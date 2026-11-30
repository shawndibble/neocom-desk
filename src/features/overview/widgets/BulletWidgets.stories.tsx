import type { ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui';
import { HOUR_MS } from '@/lib/age';
import type { StockBoardItem } from '@/features/stockTargets/stockBoard';
import type { PayeeOwed } from '../data/miningTaxPayees';
import { Widget } from './Widget';
import { buildView, allKindIds, ensureBuilders } from './data/models';
import { corpStarbases } from './data/corpStarbaseModels';
import type { CorpStarbaseRow } from './data/corpFeeds';
import type { BuildContext, Feeds, KindView } from './data/types';
import { GRID_GAP, flexRule } from './gridStyle';
import type { WidgetSize } from './kinds';

const meta = {
  title: 'overview/BulletWidgets',
  parameters: { layout: 'fullscreen' },
  loaders: [() => ensureBuilders(allKindIds())],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const NOW = Date.UTC(2026, 10, 29, 8, 0);
const SUMMARY = { out: 0, low: 0, ok: 0, over: 0, readyToList: 0, costToFill: 0, unpricedShort: 0 };

const item = (
  typeId: number,
  name: string,
  listed: number,
  target: number,
  fromHangar = 0,
  fromJobs = 0
): StockBoardItem => {
  const short = Math.max(0, target - listed);
  return {
    typeId,
    name,
    target,
    listed,
    fromHangar: Math.min(short, fromHangar),
    fromJobs: Math.min(short - Math.min(short, fromHangar), fromJobs),
    toSource: Math.max(0, short - fromHangar - fromJobs),
    status: listed <= 0 ? 'out' : listed < target / 2 ? 'low' : listed > target ? 'over' : 'ok',
  };
};

const stockFeeds = (): Feeds => ({
  stock: {
    loading: false,
    error: false,
    data: {
      board: {
        markets: [
          {
            listId: 'efa',
            name: 'Efa VI - Moon 2 - Home',
            summary: { ...SUMMARY, out: 1, low: 2, ok: 3, over: 1, costToFill: 84_000_000 },
            items: [
              item(1, 'Drake', 0, 4),
              item(2, 'Nanite Repair Paste', 1_400, 5_000, 600),
              item(3, 'Hornet EC-300', 30, 120, 0, 40),
              item(4, 'Helium Fuel Block', 9_000, 12_000),
              item(5, 'Mobile Depot', 6, 8),
              item(6, 'Scourge Heavy Missile', 48_000, 50_000),
              item(7, 'Hobgoblin II', 260, 200),
            ],
          },
          {
            listId: 'amarr',
            name: 'Amarr VIII (Oris) - Emperor Family Academy',
            summary: { ...SUMMARY, low: 1, ok: 1 },
            items: [item(8, 'Large Skill Injector', 1, 3), item(9, 'Tengu', 2, 2)],
          },
        ],
        totals: { out: 1, low: 3 },
        counted: true,
      },
    },
  },
});

const payee = (name: string, unpaidIsk: number, oldestDays: number): PayeeOwed => ({
  payeeId: name,
  name,
  unpaidIsk,
  oldestDays,
  entries: 4,
});

const miningFeeds = (payees: PayeeOwed[]) => (): Feeds => ({
  mining: {
    loading: false,
    error: false,
    data: {
      unpaidIsk: payees.reduce((sum, p) => sum + p.unpaidIsk, 0),
      payeeCount: payees.length,
      unassignedCount: 0,
      oldestUnpaidDays: Math.max(...payees.map((p) => p.oldestDays ?? 0)),
      needsReauth: false,
      fetchedAt: new Date(NOW),
      payees,
      characterCount: 2,
      missingCharacterNames: [],
    },
  },
});

const PAYEES = [
  payee('Lazerhawks Holding', 148_000_000, 41),
  payee('Efa Moon Collective', 62_500_000, 12),
  payee('Sanctum Mining Co', 18_200_000, 4),
];

const LARGE = 12235;
const SMALL = 20060;
const tower = (
  starbaseId: number,
  systemId: number,
  typeId: number,
  fuelDays: number,
  over: Partial<CorpStarbaseRow> = {}
): CorpStarbaseRow => ({
  starbaseId,
  systemId,
  typeId,
  state: 'online',
  reinforcedUntilMs: null,
  unanchorsAtMs: null,
  bay: { fuelBlocks: Math.round((typeId === LARGE ? 40 : 10) * 24 * fuelDays), strontium: 400 },
  bayReadAtMs: NOW,
  ...over,
});

const starbaseFeeds = (): Feeds => ({
  corpStarbases: {
    loading: false,
    error: false,
    data: {
      readable: true,
      needsReauth: false,
      fetchedAt: new Date(NOW),
      fromCache: false,
      starbases: [
        tower(1, 1, LARGE, 2.4),
        tower(2, 2, SMALL, 11),
        tower(3, 3, LARGE, 26, { state: 'reinforced', reinforcedUntilMs: NOW + 30 * HOUR_MS }),
        tower(4, 4, SMALL, 5.5),
        tower(5, 5, LARGE, 19),
      ],
      typeNames: new Map([
        [LARGE, 'Caldari Control Tower'],
        [SMALL, 'Caldari Control Tower Small'],
      ]),
      systemNames: new Map([
        [1, 'Efa'],
        [2, 'Kador Prime'],
        [3, 'Stain'],
        [4, 'Hek'],
        [5, 'Tama'],
      ]),
    },
  },
});

function Board({
  kind,
  feeds,
  build = (feeds, ctx) => buildView(kind, feeds, ctx),
  sizes = ['S', 'M', 'L', 'F'],
}: {
  kind: string;
  feeds: () => Feeds;
  build?: (feeds: Feeds, ctx: BuildContext) => KindView;
  sizes?: WidgetSize[];
}): ReactNode {
  const { t } = useTranslation();
  const built = build(feeds(), {
    t,
    now: NOW,
    zone: 'UTC',
    range: 30,
    activeCharacterId: 91,
    scopeAll: false,
    notTrainingAlert: false,
  } as BuildContext);
  return (
    <div className="mx-auto grid max-w-page gap-3 px-4 pt-3 pb-8">
      <PageHeader title="Overview" />
      <div className="flex flex-wrap items-start" style={{ gap: GRID_GAP }}>
        {sizes.map((size) => (
          <div key={size} style={flexRule(size, false)}>
            <Widget
              widget={{ id: size, kind, size, view: 'chart', scope: 'header', showOnPhone: true }}
              previewView={built}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export const StockEverySize: Story = {
  render: () => <Board kind="stock" feeds={stockFeeds} />,
};
export const MiningTaxEverySize: Story = {
  render: () => <Board kind="miningTax" feeds={miningFeeds(PAYEES)} />,
};
export const MiningTaxOnePayee: Story = {
  render: () => (
    <Board kind="miningTax" feeds={miningFeeds(PAYEES.slice(1, 2))} sizes={['S', 'M']} />
  ),
};
export const StarbasesEverySize: Story = {
  render: () => <Board kind="corpStarbases" feeds={starbaseFeeds} build={corpStarbases} />,
};
