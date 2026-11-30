import type { ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui';
import { HOUR_MS } from '@/lib/age';
import type { SkillQueueEntry } from '@/esi/endpoints';
import type { SkillCatalog } from '@/features/skills/skillMap';
import { Widget } from './Widget';
import { trainingAcross } from './data/trainingAcross';
import type { TrainingAllData } from './data/loaders';
import type { BuildContext } from './data/types';
import { GRID_GAP, flexRule } from './gridStyle';
import type { WidgetSize, WidgetView } from './kinds';

const meta = {
  title: 'overview/TrainingWidget',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const NOW = Date.UTC(2026, 10, 29, 8, 0);
const at = (hours: number) => new Date(NOW + hours * HOUR_MS).toISOString();

const queue = (...levels: [number, number, number][]): SkillQueueEntry[] => {
  let start = -levels[0]![1];
  return levels.map(([skill, done, hours], i) => {
    const entry = {
      skill_id: skill,
      queue_position: i,
      finished_level: 5,
      start_date: at(i === 0 ? -done : start),
      finish_date: at((i === 0 ? -done : start) + hours),
    };
    start = (i === 0 ? -done : start) + hours;
    return entry;
  });
};

const NAMES: Record<number, string> = {
  1: 'Caldari Battleship',
  2: 'Missile Projection',
  3: 'Navigation',
  4: 'Shield Upgrades',
  5: 'Drones',
};

const DATA: TrainingAllData = {
  characters: [
    {
      characterId: 91,
      name: 'Kestrel Vane',
      queue: queue([1, 50, 64], [2, 0, 30], [3, 0, 40]),
      needsReauth: false,
    },
    { characterId: 92, name: 'Orsa Tellemar', queue: [], needsReauth: false },
    { characterId: 93, name: 'Mira Halcyon', queue: queue([4, 10, 18]), needsReauth: false },
    { characterId: 94, name: 'Ivo Brask', queue: queue([5, 3, 90]), needsReauth: false },
  ],
  skipped: 0,
  catalog: {
    bySkillTypeID: new Map(Object.entries(NAMES).map(([id, name]) => [Number(id), { name }])),
  } as unknown as SkillCatalog,
  fetchedAt: new Date(NOW),
  fromCache: false,
};

function Board({ sizes, view }: { sizes: WidgetSize[]; view: WidgetView }): ReactNode {
  const { t } = useTranslation();
  const built = trainingAcross({ trainingAll: { data: DATA, error: false, loading: false } }, {
    t,
    now: NOW,
    zone: 'UTC',
    range: 30,
    activeCharacterId: 91,
    scopeAll: true,
    notTrainingAlert: true,
  } as BuildContext);
  return (
    <div className="mx-auto grid max-w-page gap-3 px-4 pt-3 pb-8">
      <PageHeader title="Overview" meta="All characters" />
      <div className="flex flex-wrap items-start" style={{ gap: GRID_GAP }}>
        {sizes.map((size) => (
          <div key={size} style={flexRule(size, false)}>
            <Widget
              widget={{ id: size, kind: 'training', size, view, scope: 'all', showOnPhone: true }}
              previewView={built}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export const AllCharactersEverySize: Story = {
  render: () => <Board sizes={['S', 'M', 'L', 'F']} view="chart" />,
};
export const AllCharactersTable: Story = { render: () => <Board sizes={['M']} view="table" /> };
export const AllCharactersPhone: Story = {
  render: () => <Board sizes={['S', 'L']} view="chart" />,
  globals: { viewport: { value: 'mobile1', isRotated: false } },
};
