import type { ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui';
import { HOUR_MS } from '@/lib/age';
import type { BoardStructureSource } from '@/engine/corp/board';
import type { StructuresBoardData } from '../data/boardData';
import { Widget } from './Widget';
import { structures } from './data/structureModels';
import type { BuildContext } from './data/types';
import { GRID_GAP, flexRule } from './gridStyle';
import type { WidgetSize, WidgetView } from './kinds';

const meta = {
  title: 'overview/StructuresWidget',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const NOW = Date.UTC(2026, 10, 29, 8, 0);
const at = (hours: number) => NOW + hours * HOUR_MS;

const structure = (
  structureId: number,
  name: string,
  fuelDays: number,
  timer?: { state: string; hours: number }
): BoardStructureSource => ({
  structureId,
  name,
  fuelExpiresMs: at(fuelDays * 24),
  state: timer?.state ?? 'shield_vulnerable',
  stateTimerEndMs: timer ? at(timer.hours) : null,
  unanchorsAtMs: null,
  services: [{ name: 'Manufacturing (Standard)', state: 'online' }],
});

const DATA: StructuresBoardData = {
  structures: [
    structure(1, 'Efa - Sotiyo Forge', 4.2),
    structure(2, 'Efa - Athanor Moon Drill', 1.7),
    structure(3, 'Kador - Raitaru Yard', 18),
    structure(4, 'Efa - Astrahus Home', 26, { state: 'armor_reinforce', hours: 9 }),
    structure(5, 'Stain - Fortizar Keep', 45, { state: 'hull_reinforce', hours: 70 }),
  ],
  structureCount: 5,
  needsReauth: false,
  fetchedAt: new Date(NOW),
};

function Board({ sizes, view }: { sizes: WidgetSize[]; view: WidgetView }): ReactNode {
  const { t } = useTranslation();
  const built = structures({ structures: { data: DATA, error: false, loading: false } }, {
    t,
    now: NOW,
    zone: 'UTC',
    range: 30,
    activeCharacterId: 91,
    scopeAll: false,
    notTrainingAlert: false,
    show: 'all',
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
                kind: 'structures',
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
export const Phone: Story = {
  render: () => <Board sizes={['S', 'M', 'L']} view="chart" />,
  globals: { viewport: { value: 'mobile1', isRotated: false } },
};
