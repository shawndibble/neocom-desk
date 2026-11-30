import type { ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui';
import type { CorporationIndustryJob } from '@/esi/endpoints';
import type { ObservedRow } from '@/engine/corpTaxBook/types';
import { shiftUtcDate, utcDay } from '@/engine/localDay';
import { HOUR_MS } from '@/lib/age';
import { Widget } from './Widget';
import { corpJobs } from './data/corpClockModels';
import { corpMining } from './data/corpPeopleModels';
import { corpSovereignty } from './data/corpSovereigntyModels';
import type {
  CorpFeedBase,
  CorpJobsFeed,
  CorpMiningFeed,
  CorpSovereigntyFeed,
} from './data/corpFeeds';
import type { Builder } from './data/builderKit';
import type { BuildContext, Feeds } from './data/types';
import { GRID_GAP, flexRule } from './gridStyle';
import type { WidgetSize } from './kinds';

const meta = {
  title: 'overview/CorpOpsWidgets',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const NOW = Date.UTC(2026, 10, 29, 18, 0);
const ok = <T,>(data: T) => ({ data, error: false, loading: false });

const base: CorpFeedBase = {
  readable: true,
  needsReauth: false,
  fetchedAt: new Date(NOW - 12 * 60_000),
  fromCache: false,
};

const JOBS: readonly [
  id: number,
  product: number,
  installer: number,
  activity: number,
  startH: number,
  endH: number,
][] = [
  [1, 601, 71, 1, -30, -1],
  [2, 602, 72, 1, -20, 3],
  [3, 603, 71, 5, -4, 9],
  [4, 604, 73, 3, -50, 26],
  [5, 605, 72, 1, -2, 40],
  [6, 606, 74, 8, -10, 70],
];

const job = ([id, product, installer, activity, startH, endH]: (typeof JOBS)[number]) =>
  ({
    job_id: id,
    installer_id: installer,
    activity_id: activity,
    blueprint_id: id,
    blueprint_type_id: product + 1000,
    blueprint_location_id: 1,
    output_location_id: 1,
    facility_id: 1,
    location_id: 1,
    runs: 1 + (id % 3) * 4,
    start_date: new Date(NOW + startH * HOUR_MS).toISOString(),
    end_date: new Date(NOW + endH * HOUR_MS).toISOString(),
    status: 'active',
    product_type_id: product,
  }) satisfies CorporationIndustryJob;

const jobs: Feeds = {
  corpJobs: ok<CorpJobsFeed>({
    ...base,
    jobs: JOBS.map(job),
    typeNames: new Map([
      [601, 'Drake'],
      [602, 'Hurricane'],
      [603, 'Nanite Repair Paste'],
      [604, 'Large Shield Extender II'],
      [605, 'Hobgoblin II'],
      [606, 'Fernite Carbide'],
    ]),
    installerNames: new Map([
      [71, 'Mirae Hask'],
      [72, 'Ivo Brask'],
      [73, 'Orsa Tellemar'],
      [74, 'Kael Dunmore'],
    ]),
  }),
};

const MINERS: readonly [id: number, name: string, perDay: number, every: number][] = [
  [91, 'Mirae Hask', 42_000, 1],
  [92, 'Ivo Brask', 30_000, 2],
  [93, 'Orsa Tellemar', 18_000, 3],
  [94, 'Kael Dunmore', 9_000, 5],
];
const ORES = [45490, 45491, 45492];

function minedRows(): ObservedRow[] {
  const today = utcDay(NOW);
  return MINERS.flatMap(([characterId, , perDay, every], m) =>
    Array.from({ length: 30 }, (_, age) => age)
      .filter((age) => age % every === 0)
      .map((age) => ({
        structureId: 1,
        characterId,
        recordedCorporationId: 98000001,
        typeId: ORES[(age + m) % ORES.length]!,
        date: shiftUtcDate(today, -age),
        quantity: perDay,
        cachedAt: new Date(NOW).toISOString(),
      }))
  );
}

const mining: Feeds = {
  corpMining: ok<CorpMiningFeed>({
    ...base,
    rows: minedRows(),
    refineryCount: 2,
    truncated: false,
    typeNames: new Map([
      [45490, 'Zeolites'],
      [45491, 'Sylvite'],
      [45492, 'Bitumens'],
    ]),
    minerNames: new Map(MINERS.map(([id, name]) => [id, name])),
  }),
};

const SKYHOOKS: readonly [id: number, system: number, planet: string, opensH: number][] = [
  [1, 30002813, 'Tama IV', 2],
  [2, 30003504, 'Efa II', 7],
  [3, 30002187, 'Amarr VIII', 15],
  [4, 30002813, 'Tama VII', 26],
];

const sovereignty: Feeds = {
  corpSovereignty: ok<CorpSovereigntyFeed>({
    ...base,
    rows: SKYHOOKS.map(([id, systemId, planetName, opensH]) => ({
      key: `skyhook:${id}`,
      kind: 'skyhook' as const,
      structureId: id,
      systemId,
      planetName,
      windowStartMs: NOW + opensH * HOUR_MS,
      windowEndMs: NOW + (opensH + 2) * HOUR_MS,
      reagents: [{ typeId: 81143, secured: 800, unsecured: 100 * id }],
      state: 'ShieldVulnerable',
      hubBay: null,
    })),
    systemNames: new Map([
      [30002813, 'Tama'],
      [30003504, 'Efa'],
      [30002187, 'Amarr'],
    ]),
    typeNames: new Map([[81143, 'Magmatic Gas']]),
    prices: new Map([[81143, 100_000]]),
    jumps: new Map(),
  }),
};

function Board({
  kind,
  build,
  feeds,
  sizes = ['S', 'M', 'L', 'F'],
}: {
  kind: string;
  build: Builder;
  feeds: Feeds;
  sizes?: WidgetSize[];
}): ReactNode {
  const { t } = useTranslation();
  const ctx: BuildContext = {
    t,
    now: NOW,
    zone: 'UTC',
    range: 30,
    activeCharacterId: 91,
    scopeAll: false,
    notTrainingAlert: false,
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
              }}
              previewView={built}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export const CorpJobsEverySize: Story = {
  render: () => <Board kind="corpJobs" build={corpJobs} feeds={jobs} />,
};
export const CorpMiningEverySize: Story = {
  render: () => <Board kind="corpMining" build={corpMining} feeds={mining} />,
};
export const CorpSovereigntyEverySize: Story = {
  render: () => <Board kind="corpSovereignty" build={corpSovereignty} feeds={sovereignty} />,
};
