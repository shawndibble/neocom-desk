import type { ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui';
import { HOUR_MS } from '@/lib/age';
import type { IndustryJob } from '@/esi/endpoints';
import type { IndustryBoardData } from '../data/boardData';
import { Widget } from './Widget';
import { industry } from './data/industryModels';
import type { BuildContext } from './data/types';
import { GRID_GAP, flexRule } from './gridStyle';
import type { WidgetSize, WidgetView } from './kinds';

const meta = {
  title: 'overview/IndustryWidget',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const NOW = Date.UTC(2026, 10, 29, 8, 0);
const at = (hours: number) => new Date(NOW + hours * HOUR_MS).toISOString();

const job = (id: number, activity: number, startHours: number, endHours: number): IndustryJob => ({
  job_id: id,
  activity_id: activity,
  blueprint_type_id: id,
  facility_id: 1,
  station_id: 60003760,
  runs: 10,
  start_date: at(startHours),
  end_date: at(endHours),
  status: 'active',
});

const KESTREL = [job(1, 1, -20, 5), job(2, 1, -4, 30), job(3, 5, -50, 60)];
const KESTREL_ALL = [...KESTREL, job(6, 1, -12, -2), job(7, 8, -6, 40)];
const ORSA = [job(4, 3, -2, 14), job(8, 11, -10, 20)];
const MIRA = [job(5, 1, -30, -1)];
const TOVA = [job(9, 1, -3, 70)];
const NAMES = new Map([
  [1, 'Hobgoblin I'],
  [2, 'Helium Fuel Block'],
  [3, 'Tengu Blueprint'],
  [4, 'Raven Blueprint'],
  [5, 'Scourge Heavy Missile'],
  [6, 'Hammerhead I'],
  [7, 'Ishtar Blueprint'],
  [8, 'Fullerides Reaction Formula'],
  [9, 'Warrior II'],
]);

const skills = (massProduction: number, laboratoryOperation: number) => ({
  massProduction,
  advancedMassProduction: 0,
  laboratoryOperation,
  advancedLaboratoryOperation: 0,
  massReactions: 0,
  advancedMassReactions: 0,
});

const slotsOf = (
  characterId: number,
  characterName: string,
  jobs: IndustryJob[],
  mfg: number,
  lab: number
) => ({
  characterId,
  characterName,
  skills: skills(mfg, lab),
  jobs: jobs.map((j) => ({ activityId: j.activity_id, endMs: Date.parse(j.end_date) })),
  jobIds: jobs.map((j) => j.job_id),
});

const DATA: IndustryBoardData = {
  jobs: KESTREL,
  allJobs: [...KESTREL, ...ORSA, ...MIRA, ...TOVA],
  slots: [
    slotsOf(91, 'Kestrel Vane', KESTREL, 4, 3),
    slotsOf(92, 'Orsa Tellemar', ORSA, 2, 2),
    slotsOf(93, 'Mira Halcyon', MIRA, 5, 0),
    slotsOf(94, 'Ivo Brask', [], 3, 1),
    slotsOf(95, 'Tova Rennick', TOVA, 1, 0),
  ],
  productNames: NAMES,
  needsReauth: false,
  fetchedAt: new Date(NOW),
};

const HEADER: IndustryBoardData = {
  ...DATA,
  jobs: KESTREL_ALL,
  allJobs: undefined,
  slots: [slotsOf(91, 'Kestrel Vane', KESTREL_ALL, 4, 3)],
};

function Board({
  sizes,
  view,
  scopeAll = true,
}: {
  sizes: WidgetSize[];
  view: WidgetView;
  scopeAll?: boolean;
}): ReactNode {
  const { t } = useTranslation();
  const data = scopeAll ? DATA : HEADER;
  const built = industry({ industry: { data, error: false, loading: false } }, {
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
                kind: 'industry',
                size,
                view,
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

export const AllCharactersEverySize: Story = {
  render: () => <Board sizes={['S', 'M', 'L', 'F']} view="chart" />,
};
export const AllCharactersFull: Story = { render: () => <Board sizes={['F']} view="chart" /> };
export const AllCharactersPhone: Story = {
  render: () => <Board sizes={['S', 'L']} view="chart" />,
  globals: { viewport: { value: 'mobile1', isRotated: false } },
};
export const HeaderCharacterEverySize: Story = {
  render: () => <Board sizes={['S', 'M', 'L', 'F']} view="chart" scopeAll={false} />,
};
