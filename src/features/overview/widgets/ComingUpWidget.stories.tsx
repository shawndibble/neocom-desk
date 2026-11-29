import type { ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui';
import { HOUR_MS } from '@/lib/age';
import type { CalendarBoardData } from '@/features/character/calendarBoardData';
import { Widget } from './Widget';
import { comingUp } from './data/characterBuilders';
import type { BuildContext } from './data/types';
import { GRID_GAP, flexRule } from './gridStyle';
import type { WidgetSize, WidgetView } from './kinds';

const meta = {
  title: 'overview/ComingUpWidget',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const NOW = Date.UTC(2026, 10, 29, 8, 0);
const at = (hours: number) => NOW + hours * HOUR_MS;

const clock = (id: string, subject: string, hours: number, startHours?: number) => ({
  id,
  subject,
  detail: '',
  deadlineMs: at(hours),
  ...(startHours === undefined ? {} : { startMs: at(startHours) }),
});

const BOARD: CalendarBoardData = {
  calendarEvents: [
    { ...clock('e1', 'Fleet op · Stain staging', 20), response: 'accepted', important: false },
    { ...clock('e2', 'Corp meeting', 78), response: 'accepted', important: false },
  ],
  skillTraining: [
    clock('0', 'Caldari Battleship V', 14.5, -50),
    clock('1', 'Missile Projection V', 40, 14.5),
  ],
  industryJobs: [
    clock('j1', 'Hobgoblin I', 5.7, -6),
    clock('j2', 'Helium Fuel Block', 19, -20),
    clock('j3', 'Tengu Blueprint Copy', 30, 2),
  ],
  planetExtractions: [clock('p1', 'Efa IV', 5.2, -30), clock('p2', 'Efa VII', 22, -20)],
  structureTimers: [clock('s1', 'Armor timer · Efa Astrahus', 9)],
  structureFuel: [clock('f1', 'Efa Athanor', 41)],
  contractExpiries: [clock('c1', 'Courier to Amarr', 27)],
  corporations: [],
  sharedPops: [],
  readableRefineries: [],
  sharingCorporations: [],
  skyhookRaidDetails: [],
  readableKinds: [
    'calendarEvent',
    'skillTraining',
    'industryJob',
    'planetExtraction',
    'structureTimer',
    'structureFuel',
    'contractExpiry',
  ],
  reauthKinds: [],
  oldestFetchedAt: new Date(NOW),
  fromCache: false,
  events: [],
  loadedAtMs: NOW,
};

function Board({ sizes, view }: { sizes: WidgetSize[]; view: WidgetView }): ReactNode {
  const { t } = useTranslation();
  const built = comingUp({ calendar: { data: BOARD, error: false, loading: false } }, {
    t,
    now: NOW,
    zone: 'UTC',
    range: 30,
    activeCharacterId: 1,
    scopeAll: false,
    notTrainingAlert: false,
    calendarEvents: 'all',
  } as BuildContext);
  return (
    <div className="mx-auto grid max-w-page gap-3 px-4 pt-3 pb-8">
      <PageHeader title="Overview" meta="Kestrel Vane" />
      <div className="flex flex-wrap items-start" style={{ gap: GRID_GAP }}>
        {sizes.map((size) => (
          <div key={size} style={flexRule(size, false)}>
            <Widget
              widget={{
                id: size,
                kind: 'comingUp',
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

export const ChartEverySize: Story = {
  render: () => <Board sizes={['S', 'M', 'L', 'F']} view="chart" />,
};
export const ChartSmallAndMedium: Story = {
  render: () => <Board sizes={['S', 'M']} view="chart" />,
};
export const ChartFull: Story = { render: () => <Board sizes={['F']} view="chart" /> };
export const ChartPhone: Story = {
  render: () => <Board sizes={['S', 'L']} view="chart" />,
  globals: { viewport: { value: 'mobile1', isRotated: false } },
};
export const TableMedium: Story = { render: () => <Board sizes={['M']} view="table" /> };
