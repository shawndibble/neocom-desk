import type { Meta, StoryObj } from '@storybook/react-vite';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui';
import type {
  FactionWarfareWidgetData,
  FwWidgetCharacter,
  FwWidgetRow,
} from '@/features/character/factionWarfare';
import { Widget } from '@/features/overview/widgets/Widget';
import { factionWarfare } from '@/features/overview/widgets/data/factionWarfareModels';
import type { BuildContext, KindView, TableModel } from '@/features/overview/widgets/data/types';
import type { WidgetSize } from '@/features/overview/widgets/kinds';
import type { Widget as WidgetModel } from '@/features/overview/widgets/layout';

const meta = {
  title: 'mockups/FactionWarfareWidget',
  tags: ['!manifest'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const SIZES: readonly WidgetSize[] = ['S', 'M', 'L', 'F'];

const row = (
  id: number,
  name: string,
  faction: string,
  rank: [number, number],
  kills: [number, number, number],
  vp: [number, number, number]
): FwWidgetRow => ({
  key: String(id),
  characterId: id,
  characterName: name,
  factionId: 500001,
  factionName: faction,
  enlistedOnMs: Date.UTC(2026, 4, 12),
  currentRank: rank[0],
  highestRank: rank[1],
  kills: { yesterday: kills[0], lastWeek: kills[1], total: kills[2] },
  victoryPoints: { yesterday: vp[0], lastWeek: vp[1], total: vp[2] },
});

const ROWS = [
  row(1, 'Kestrel Vane', 'Caldari State', [4, 5], [3, 14, 412], [160, 860, 21_400]),
  row(2, 'Orsa Tellemar', 'Minmatar Republic', [2, 2], [0, 5, 96], [40, 380, 6_900]),
];

const pilot = (id: number, name: string, status: FwWidgetCharacter['status']) => ({
  characterId: id,
  name,
  status,
});

const LIVE: FactionWarfareWidgetData = {
  characters: [pilot(1, 'Kestrel Vane', 'enlisted'), pilot(2, 'Orsa Tellemar', 'enlisted')],
  rows: ROWS,
  fetchedAt: new Date(0),
  fromCache: false,
};

const NONE: FactionWarfareWidgetData = {
  characters: [pilot(1, 'Kestrel Vane', 'notEnlisted'), pilot(2, 'Orsa Tellemar', 'notEnlisted')],
  rows: [],
  fetchedAt: new Date(0),
  fromCache: false,
};

const NO_PERMISSION: FactionWarfareWidgetData = {
  characters: [
    pilot(1, 'Kestrel Vane', 'needsPermission'),
    pilot(2, 'Orsa Tellemar', 'needsPermission'),
  ],
  rows: [],
  fetchedAt: new Date(0),
  fromCache: false,
};

type Rework = (view: KindView, rows: readonly FwWidgetRow[]) => KindView;

function Board({
  feed,
  view,
  rework,
}: {
  feed: FactionWarfareWidgetData;
  view: WidgetModel['view'];
  rework?: Rework;
}) {
  const { t } = useTranslation();
  const built = factionWarfare({ factionWarfare: { data: feed, error: false, loading: false } }, {
    t,
    now: 0,
    range: 30,
    activeCharacterId: 1,
    scopeAll: true,
    notTrainingAlert: false,
  } as BuildContext);
  const shown = rework ? rework(built, feed.rows) : built;
  return (
    <div className="mx-auto grid max-w-page gap-3 px-4 pt-3 pb-8">
      <PageHeader title="Overview" meta="All characters" />
      <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {SIZES.map((size) => (
          <div key={size} className={size === 'F' ? 'sm:col-span-2 lg:col-span-4' : undefined}>
            <Widget
              widget={{ id: `fw-${size}`, kind: 'factionWarfare', size, view, scope: 'all' }}
              previewView={shown}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

const PHONE = { viewport: { value: 'mobile1', isRotated: false } } as const;

const num = (n: number) => n.toLocaleString('en-US');
const sum = (rows: readonly FwWidgetRow[], pick: (r: FwWidgetRow) => number) =>
  rows.reduce((total, r) => total + pick(r), 0);

const killsKey: Rework = (view, rows) => ({
  ...view,
  number: {
    value: num(sum(rows, (r) => r.kills.lastWeek)),
    unit: 'kills last week',
    secondary: {
      text: `${num(sum(rows, (r) => r.victoryPoints.lastWeek))} victory points last week`,
    },
    notes: [rows.map((r) => `${r.characterName} ${r.kills.lastWeek}`).join(' · ')],
    tone: 'clear',
  },
});

const rankKey: Rework = (view, rows) => ({
  ...view,
  number: {
    value: rows.map((r) => `Rank ${r.currentRank}`).join(' · '),
    unit: 'current rank',
    secondary: { text: rows.map((r) => `best ${r.highestRank}`).join(' · ') },
    notes: ['Ranks cannot be added up, so there is no single figure across Characters.'],
    tone: 'clear',
  },
});

export const Q1_NumberA_VictoryPointsLastWeek: Story = {
  render: () => <Board feed={LIVE} view="number" />,
};
export const Q1_NumberA_VictoryPointsLastWeek_Phone: Story = {
  ...Q1_NumberA_VictoryPointsLastWeek,
  globals: PHONE,
};
export const Q1_NumberB_KillsLastWeek: Story = {
  render: () => <Board feed={LIVE} view="number" rework={killsKey} />,
};
export const Q1_NumberB_KillsLastWeek_Phone: Story = {
  ...Q1_NumberB_KillsLastWeek,
  globals: PHONE,
};
export const Q1_NumberC_CurrentRank: Story = {
  render: () => <Board feed={LIVE} view="number" rework={rankKey} />,
};
export const Q1_NumberC_CurrentRank_Phone: Story = { ...Q1_NumberC_CurrentRank, globals: PHONE };

const rankRing: Rework = (view, rows) => {
  const first = rows[0]!;
  const ring: KindView['charts'] = {
    ...view.charts,
    S: {
      kind: 'donut',
      parts: [{ key: 'rank', label: 'Rank', value: first.currentRank ?? 0, color: 'accent' }],
      of: 9,
      centre: `${first.currentRank}`,
      centreNote: 'rank',
      summary: `${first.characterName} is rank ${first.currentRank}.`,
    },
    M: {
      kind: 'hbars',
      rows: rows.map((r) => ({
        key: r.key,
        label: r.characterName,
        share: r.kills.lastWeek / Math.max(...rows.map((x) => x.kills.lastWeek)),
        text: num(r.kills.lastWeek),
        color: 'warning',
      })),
      note: 'Kills last week, per Character',
      summary: 'Kills last week per Character.',
    },
    L: {
      kind: 'hbars',
      rows: rows.flatMap((r) => [
        {
          key: `${r.key}:vp`,
          label: `${r.characterName} VP`,
          share: r.victoryPoints.lastWeek / 860,
          text: num(r.victoryPoints.lastWeek),
          color: 'accent' as const,
        },
        {
          key: `${r.key}:k`,
          label: `${r.characterName} kills`,
          share: r.kills.lastWeek / 14,
          text: num(r.kills.lastWeek),
          color: 'warning' as const,
        },
      ]),
      note: 'Last week, rank in the label',
      summary: 'Victory points and kills last week.',
    },
  };
  return { ...view, charts: { ...ring, F: ring.L! } };
};

export const Q2_ChartA_BarsLadder: Story = {
  render: () => <Board feed={LIVE} view="chart" />,
};
export const Q2_ChartA_BarsLadder_Phone: Story = { ...Q2_ChartA_BarsLadder, globals: PHONE };
export const Q2_ChartB_RankRingLadder: Story = {
  render: () => <Board feed={LIVE} view="chart" rework={rankRing} />,
};
export const Q2_ChartB_RankRingLadder_Phone: Story = {
  ...Q2_ChartB_RankRingLadder,
  globals: PHONE,
};

const merged: Rework = (view, rows) => {
  const table: TableModel = {
    fitWidth: true,
    columns: [
      { key: 'character', label: 'Character', nameFloor: true, priority: 0, minWidth: 108 },
      { key: 'vp', label: 'Victory points', align: 'end', priority: 1, minWidth: 120 },
      { key: 'kills', label: 'Kills', align: 'end', priority: 2, minWidth: 96 },
      { key: 'rank', label: 'Rank', priority: 3, minWidth: 72 },
    ],
    rows: rows.map((r) => ({
      key: r.key,
      cells: [
        r.characterName,
        `${num(r.victoryPoints.lastWeek)} wk · ${num(r.victoryPoints.yesterday)} yd`,
        `${r.kills.lastWeek} wk · ${r.kills.yesterday} yd`,
        `${r.currentRank} (best ${r.highestRank})`,
      ],
    })),
    footer: 'Totals and enlisted date are not shown.',
  };
  return { ...view, table, belowTables: undefined };
};

export const Q3_TableA_TenColumnsByPriority: Story = {
  render: () => <Board feed={LIVE} view="table" />,
};
export const Q3_TableA_TenColumnsByPriority_Phone: Story = {
  ...Q3_TableA_TenColumnsByPriority,
  globals: PHONE,
};
export const Q3_TableB_FourMergedColumns: Story = {
  render: () => <Board feed={LIVE} view="table" rework={merged} />,
};
export const Q3_TableB_FourMergedColumns_Phone: Story = {
  ...Q3_TableB_FourMergedColumns,
  globals: PHONE,
};

export const Empty_NoCharacterEnlisted: Story = {
  render: () => <Board feed={NONE} view="table" />,
};
export const Empty_NoCharacterEnlisted_Phone: Story = {
  ...Empty_NoCharacterEnlisted,
  globals: PHONE,
};
export const PermissionMissing: Story = {
  render: () => <Board feed={NO_PERMISSION} view="number" />,
};
export const PermissionMissing_Phone: Story = { ...PermissionMissing, globals: PHONE };
