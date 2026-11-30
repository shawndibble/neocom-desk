import type { ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui';
import { HOUR_MS } from '@/lib/age';
import { groupColoniesIntoBatches } from '@/engine/pi/colonyBatches';
import type { BoardColony, PlanetaryBoardData } from '../data/boardData';
import { Widget } from './Widget';
import { planetary } from './data/planetaryModels';
import type { BuildContext } from './data/types';
import { GRID_GAP, flexRule } from './gridStyle';
import type { WidgetSize, WidgetView } from './kinds';

const meta = {
  title: 'overview/PlanetaryWidget',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const NOW = Date.UTC(2026, 10, 29, 8, 0);
const at = (hours: number) => NOW + hours * HOUR_MS;

const colony = (
  planetId: number,
  name: string,
  runs: [startHours: number, endHours: number, heads: number][],
  storage?: [usedM3: number, capacityM3: number]
): BoardColony => {
  const programs = runs.flatMap(([start, end, heads]) =>
    Array.from({ length: heads }, () => ({ startMs: at(start), endMs: at(end) }))
  );
  return {
    planetId,
    name,
    status: {
      idle: programs.some((program) => program.endMs <= NOW),
      soonestExpiryMs: programs.length
        ? Math.min(...programs.map((program) => program.endMs))
        : null,
    },
    programCount: programs.length,
    programs,
    ...(storage ? { storage: { usedM3: storage[0], capacityM3: storage[1] } } : {}),
  };
};

const COLONIES = [
  colony(1, 'Efa IV', [[-68.9, 3.1, 2]], [4_100, 10_000]),
  colony(2, 'Efa VII', [[-50, 22, 2]], [15_400, 22_000]),
  colony(3, 'Efa II', [[-65, 31, 1]], [2_200, 10_000]),
  colony(4, 'Kador III', [[-71, 49, 2]], [20_300, 22_000]),
  colony(5, 'Efa IX', [[-30, -4, 1]], [9_800, 10_000]),
  colony(6, 'Efa V', [], [0, 0]),
];

const boardOf = (colonies: BoardColony[]): PlanetaryBoardData => ({
  batches: groupColoniesIntoBatches(colonies, (c) => c.status, NOW),
  colonyCount: colonies.length,
  programCount: colonies.reduce((sum, c) => sum + (c.programCount ?? 0), 0),
  needsReauth: false,
  fetchedAt: new Date(NOW),
  loadedAt: NOW,
});

const DATA = boardOf(COLONIES);
const BEFORE_STORAGE = boardOf(COLONIES.map((c) => ({ ...c, storage: undefined })));

function Board({
  sizes,
  view,
  data = DATA,
}: {
  sizes: WidgetSize[];
  view: WidgetView;
  data?: PlanetaryBoardData;
}): ReactNode {
  const { t } = useTranslation();
  const built = planetary({ planetary: { data, error: false, loading: false } }, {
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
              widget={{
                id: size,
                kind: 'planetary',
                size,
                view,
                scope: 'header',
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

export const EverySize: Story = {
  render: () => <Board sizes={['S', 'M', 'L', 'F']} view="chart" />,
};
export const Full: Story = { render: () => <Board sizes={['F']} view="chart" /> };
export const FullTable: Story = { render: () => <Board sizes={['F']} view="table" /> };
export const FullBeforeStorage: Story = {
  render: () => <Board sizes={['F']} view="chart" data={BEFORE_STORAGE} />,
};
export const Phone: Story = {
  render: () => <Board sizes={['S', 'M', 'L']} view="chart" />,
  globals: { viewport: { value: 'mobile1', isRotated: false } },
};
