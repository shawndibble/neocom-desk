import type { ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui';
import { HOUR_MS } from '@/lib/age';
import type { BoardExtractionSource, BoardStructureSource } from '@/engine/corp/board';
import { toMoonChunkSources } from '@/features/character/calendarBoardSources';
import type { MoonChunksBoardData, StructuresBoardData } from '../data/boardData';
import { Widget } from './Widget';
import { corpDeadlines } from './data/corpClockModels';
import type { CorpDeadlinesSlice, CorpJobsFeed } from './data/corpFeeds';
import { moonChunks } from './data/structureModels';
import type { BuildContext, Feeds, KindView } from './data/types';
import { GRID_GAP, flexRule } from './gridStyle';
import type { WidgetSize } from './kinds';

const meta = {
  title: 'overview/CorpClocksWidgets',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const NOW = Date.UTC(2026, 10, 30, 8, 0);
const at = (hours: number) => NOW + hours * HOUR_MS;
const FETCHED = new Date(NOW - HOUR_MS);
const PHONE = { viewport: { value: 'mobile1', isRotated: false } } as const;

const CORPS = [
  { id: 98000001, ticker: 'ASHV', name: 'Ashen Vanguard' },
  { id: 98000002, ticker: 'HLD1', name: 'Ashen Holdings One' },
];
const LABELS = new Map(CORPS.map(({ id, ticker, name }) => [id, { ticker, name }]));

const drill = (
  structureId: number,
  subject: string,
  arrivalHours: number,
  cycleDays: number | null
): BoardExtractionSource => ({
  structureId,
  subject,
  chunkArrivalMs: at(arrivalHours),
  naturalDecayMs: at(arrivalHours + 3),
  ...(cycleDays === null ? {} : { extractionStartMs: at(arrivalHours - cycleDays * 24) }),
});

const DRILLS: BoardExtractionSource[] = [
  drill(1, 'Efa VI - Moon 4 - Athanor', -1, 14),
  drill(2, 'Efa VII - Moon 1 - Tatara', 11, 7),
  drill(3, 'Kador II - Moon 2 - Athanor', 52, 21),
  drill(4, 'Efa III - Moon 9 - Athanor', 100, 28),
  drill(5, 'Stain IV - Moon 3 - Tatara [ABCD]', 30, null),
  { ...drill(6, 'Efa II - Moon 5 - Tatara [HLD1]', -20, 14), expiryHours: 36 },
  { ...drill(6, 'Efa II - Moon 5 - Tatara [HLD1]', 14 * 24 - 10, 14), expiryHours: 36 },
];

const moonRead = (extractions: BoardExtractionSource[]): MoonChunksBoardData => ({
  chunks: extractions.flatMap((extraction) =>
    toMoonChunkSources([extraction], NOW).map((chunk) =>
      extraction.corporation ? { ...chunk, corporation: extraction.corporation } : chunk
    )
  ),
  extractions,
  needsReauth: false,
  fetchedAt: FETCHED,
  loadedAt: NOW,
});

const allMoons = (): MoonChunksBoardData =>
  moonRead(
    [...DRILLS.slice(0, 4), DRILLS[5]!].map((extraction, i) => ({
      ...extraction,
      corporation: CORPS[i % 2]!,
    }))
  );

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
  services: [],
});

const STRUCTURES: BoardStructureSource[] = [
  structure(11, 'Efa - Sotiyo Forge', 1.7),
  structure(12, 'Efa - Astrahus Home', 26, { state: 'armor_reinforce', hours: 9 }),
  structure(13, 'Stain - Fortizar Keep', 45, { state: 'hull_reinforce', hours: 70 }),
  structure(14, 'Kador - Raitaru Yard', 4.5),
];

const structuresRead = (list: BoardStructureSource[]): StructuresBoardData => ({
  structures: list,
  structureCount: list.length,
  needsReauth: false,
  fetchedAt: FETCHED,
});

const NO_JOBS: CorpJobsFeed = {
  readable: true,
  needsReauth: false,
  fetchedAt: FETCHED,
  fromCache: false,
  jobs: [],
  typeNames: new Map(),
  installerNames: new Map(),
};

const ok = <T,>(data: T) => ({ data, error: false, loading: false });

const slice = (
  corporationId: number,
  structures: BoardStructureSource[],
  drills: BoardExtractionSource[]
): CorpDeadlinesSlice => ({
  corporationId,
  structures: structuresRead(structures),
  moonChunks: moonRead(drills),
  jobs: NO_JOBS,
  starbases: null,
  sovereignty: null,
  failed: false,
});

type Kind = 'moonChunks' | 'corpDeadlines';
const BUILDERS = { moonChunks, corpDeadlines };

function Board({
  kind,
  feeds,
  scopeAll = false,
  sizes = ['S', 'M', 'L', 'F'],
}: {
  kind: Kind;
  feeds: Feeds;
  scopeAll?: boolean;
  sizes?: WidgetSize[];
}): ReactNode {
  const { t } = useTranslation();
  const built: KindView = BUILDERS[kind](feeds, {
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

const MOONS: Feeds = { moonChunks: ok(moonRead(DRILLS)) };
const MOONS_ALL: Feeds = { moonChunksAll: ok(allMoons()) };
const MOON_ONE: Feeds = {
  moonChunks: ok(moonRead([drill(2, 'Efa VII - Moon 1 - Tatara', 11, 7)])),
};

const DEADLINES: Feeds = {
  structures: ok(structuresRead(STRUCTURES)),
  moonChunks: ok(moonRead(DRILLS.slice(0, 3))),
  corpJobs: ok(NO_JOBS),
};
const DEADLINES_ALL: Feeds = {
  corpDeadlinesAll: ok({
    corporations: [
      slice(CORPS[0]!.id, STRUCTURES.slice(0, 2), DRILLS.slice(0, 2)),
      slice(CORPS[1]!.id, STRUCTURES.slice(2), DRILLS.slice(2, 3)),
    ],
    labels: LABELS,
  }),
};
const DEADLINE_ONE: Feeds = {
  structures: ok(structuresRead([structure(12, 'Efa - Astrahus Home', 6)])),
  moonChunks: ok(moonRead([])),
  corpJobs: ok(NO_JOBS),
};

export const MoonChunksEverySize: Story = {
  render: () => <Board kind="moonChunks" feeds={MOONS} />,
};
export const MoonChunksAllCorporations: Story = {
  render: () => <Board kind="moonChunks" feeds={MOONS_ALL} scopeAll />,
};
export const MoonChunksSingle: Story = {
  render: () => <Board kind="moonChunks" feeds={MOON_ONE} />,
};
export const MoonChunksPhone: Story = {
  render: () => <Board kind="moonChunks" feeds={MOONS} sizes={['S', 'M', 'L']} />,
  globals: PHONE,
};

export const CorpDeadlinesEverySize: Story = {
  render: () => <Board kind="corpDeadlines" feeds={DEADLINES} />,
};
export const CorpDeadlinesAllCorporations: Story = {
  render: () => <Board kind="corpDeadlines" feeds={DEADLINES_ALL} scopeAll />,
};
export const CorpDeadlinesSingle: Story = {
  render: () => <Board kind="corpDeadlines" feeds={DEADLINE_ONE} />,
};
export const CorpDeadlinesPhone: Story = {
  render: () => <Board kind="corpDeadlines" feeds={DEADLINES} sizes={['S', 'M', 'L']} />,
  globals: PHONE,
};
