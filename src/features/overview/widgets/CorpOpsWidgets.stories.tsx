import type { ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui';
import type { ObservedRow } from '@/engine/corpTaxBook/types';
import type { CorporationIndustryJob } from '@/esi/endpoints';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import type { PilotStats } from '@/lib/zkillboard';
import { Widget } from './Widget';
import { corpJobs } from './data/corpClockModels';
import type {
  CorpFeedBase,
  CorpJobsFeed,
  CorpKillmailsFeed,
  CorpKillsFeed,
  CorpMiningFeed,
  CorpMiningPricesFeed,
  CorpSovereigntyFeed,
} from './data/corpFeeds';
import { corpKills } from './data/corpOpsModels';
import { corpMining } from './data/corpPeopleModels';
import { corpSovereignty } from './data/corpSovereigntyModels';
import type { KillmailEntry } from './data/killmailFeed';
import type { BuildContext, Feeds } from './data/types';
import { GRID_GAP, flexRule } from './gridStyle';
import type { WidgetSize } from './kinds';

const meta = {
  title: 'overview/CorpOpsWidgets',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const NOW = Date.UTC(2026, 10, 29, 8, 0);
const BASE: CorpFeedBase = {
  readable: true,
  needsReauth: false,
  fetchedAt: new Date(NOW - HOUR_MS),
  fromCache: false,
};

function job(
  jobId: number,
  installer: number,
  activity: number,
  startHours: number,
  endHours: number,
  product: number
): CorporationIndustryJob {
  return {
    job_id: jobId,
    installer_id: installer,
    activity_id: activity,
    blueprint_id: jobId,
    blueprint_type_id: product,
    product_type_id: product,
    blueprint_location_id: 1,
    output_location_id: 1,
    facility_id: 1,
    location_id: 1,
    runs: 10,
    start_date: new Date(NOW + startHours * HOUR_MS).toISOString(),
    end_date: new Date(NOW + endHours * HOUR_MS).toISOString(),
    status: endHours < 0 ? 'ready' : 'active',
  };
}

const JOBS: CorpJobsFeed = {
  ...BASE,
  jobs: [
    job(1, 77, 1, -20, 14, 1),
    job(2, 77, 1, -6, 30, 2),
    job(3, 77, 4, -30, 50, 3),
    job(4, 78, 1, -40, -2, 4),
    job(5, 78, 11, -10, 20, 5),
    job(6, 79, 8, -5, 9, 6),
    job(7, 79, 5, -12, 70, 3),
    job(8, 80, 1, -2, 120, 3),
  ],
  typeNames: new Map([
    [1, 'Nitrogen Fuel Block'],
    [2, 'Tritanium Bar'],
    [3, 'Drake'],
    [4, 'Hobgoblin II'],
    [5, 'Fullerides'],
    [6, 'Hammerhead II'],
  ]),
  installerNames: new Map([
    [77, 'Aria Voss'],
    [78, 'Bren Okafor'],
    [79, 'Cass Lindqvist'],
    [80, 'Dov Arkady'],
  ]),
};

const ORES: [number, string, number][] = [
  [45490, 'Zeolites', 9_800],
  [45491, 'Sylvite', 11_200],
  [45493, 'Cobaltite', 48_500],
  [46284, 'Euxenite', 61_000],
  [45496, 'Vanadinite', 190_000],
  [46676, 'Ytterbite', 410_000],
];
const MINERS: [number, string][] = [
  [91, 'Aria Voss'],
  [92, 'Bren Okafor'],
  [93, 'Cass Lindqvist'],
  [94, 'Dov Arkady'],
];

function miningRows(): ObservedRow[] {
  const rows: ObservedRow[] = [];
  for (let day = 0; day < 30; day++) {
    if (day % 7 === 3 || day % 11 === 5) continue;
    MINERS.forEach(([characterId], m) => {
      if ((day + m) % 3 === 0) return;
      const [typeId] = ORES[(day + m * 2) % ORES.length]!;
      rows.push({
        structureId: 1,
        characterId,
        recordedCorporationId: 1,
        typeId,
        date: new Date(NOW - day * DAY_MS).toISOString().slice(0, 10),
        quantity: 4_000 + ((day * 13 + m * 29) % 9) * 1_500,
        cachedAt: '',
      });
    });
  }
  return rows;
}

const MINING: CorpMiningFeed = {
  ...BASE,
  rows: miningRows(),
  refineryCount: 2,
  truncated: false,
  typeNames: new Map(ORES.map(([id, name]) => [id, name])),
  minerNames: new Map(MINERS),
};

const MINING_PRICES: CorpMiningPricesFeed = {
  ...BASE,
  unitPrices: new Map(ORES.map(([id, , price]) => [id, price])),
  hub: 'Amarr',
  failed: false,
};

const SHIPS = [626, 22456, 11993, 12034];
const FLOWN = [22456, 22456, 11993, 626, 22456, 17738];
const EVENING = [19, 20, 21, 21, 22, 22, 23, 0, 18, 20];

function killmails(): KillmailEntry[] {
  const out: KillmailEntry[] = [];
  for (let i = 0; i < 90; i++) {
    const day = (i * 7) % 29;
    const hour = EVENING[(i * 3) % EVENING.length]!;
    const dayStart = Math.floor((NOW - day * DAY_MS) / DAY_MS) * DAY_MS;
    const timeMs = Math.min(NOW - HOUR_MS, dayStart + hour * HOUR_MS + ((i * 11) % 50) * 60_000);
    const loss = i % 7 === 4;
    out.push({
      killmailId: 2000 + i,
      side: loss ? 'loss' : 'kill',
      timeMs,
      systemId: 30002187,
      shipTypeId: SHIPS[i % SHIPS.length]!,
      flownTypeId: loss ? SHIPS[i % SHIPS.length]! : FLOWN[i % FLOWN.length]!,
      value: loss ? 220_000_000 : 40_000_000 + ((i * 37) % 9) * 25_000_000,
    });
  }
  return out.sort((a, b) => b.timeMs - a.timeMs);
}

const STATS: PilotStats = {
  kills: 11_402,
  losses: 2_041,
  iskDestroyed: 8.4e12,
  iskLost: 1.6e12,
  iskEfficiency: 0.84,
  soloKills: 0,
  dangerRatio: null,
  gangRatio: null,
  topShips: [],
  memberCount: null,
};

const KILLS: CorpKillsFeed = {
  ...BASE,
  corporationId: 98000001,
  stats: STATS,
  failed: null,
};

const KILLMAILS: CorpKillmailsFeed = {
  ...BASE,
  corporationId: 98000001,
  failed: null,
  killmails: {
    entries: killmails(),
    reachesBackTo: null,
    typeNames: new Map([
      [626, 'Vexor'],
      [22456, 'Sabre'],
      [11993, 'Cerberus'],
      [12034, 'Hound'],
      [17738, 'Machariel'],
    ]),
    systemNames: new Map([[30002187, 'Amarr']]),
  },
};

const ok = <T,>(data: T) => ({ data, error: false, loading: false });
const SKYHOOKS: readonly [id: number, system: number, planet: string, opensH: number][] = [
  [1, 30002813, 'Tama IV', 2],
  [2, 30003504, 'Efa II', 7],
  [3, 30002187, 'Amarr VIII', 15],
  [4, 30002813, 'Tama VII', 26],
];

const SOVEREIGNTY: CorpSovereigntyFeed = {
  ...BASE,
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
};

const FEEDS: Feeds = {
  corpJobs: ok(JOBS),
  corpMining: ok(MINING),
  corpMiningPrices: ok(MINING_PRICES),
  corpKills: ok(KILLS),
  corpKillmails: ok(KILLMAILS),
  corpSovereignty: ok(SOVEREIGNTY),
};
const BUILDERS = { corpJobs, corpMining, corpKills, corpSovereignty };
type Kind = keyof typeof BUILDERS;

function Board({ kind, sizes }: { kind: Kind; sizes: WidgetSize[] }): ReactNode {
  const { t } = useTranslation();
  const built = BUILDERS[kind](FEEDS, {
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
      <PageHeader title="Corp Board" meta="Ashen Vanguard" />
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

const EVERY: WidgetSize[] = ['S', 'M', 'L', 'F'];
const PHONE = { viewport: { value: 'mobile1', isRotated: false } } as const;

export const CorpJobsEverySize: Story = { render: () => <Board kind="corpJobs" sizes={EVERY} /> };
export const CorpJobsPhone: Story = {
  render: () => <Board kind="corpJobs" sizes={['S', 'M', 'L']} />,
  globals: PHONE,
};
export const CorpMiningEverySize: Story = {
  render: () => <Board kind="corpMining" sizes={EVERY} />,
};
export const CorpMiningPhone: Story = {
  render: () => <Board kind="corpMining" sizes={['S', 'M', 'L']} />,
  globals: PHONE,
};
export const CorpKillsEverySize: Story = {
  render: () => <Board kind="corpKills" sizes={EVERY} />,
};
export const CorpKillsPhone: Story = {
  render: () => <Board kind="corpKills" sizes={['S', 'M', 'L']} />,
  globals: PHONE,
};
export const CorpSovereigntyEverySize: Story = {
  render: () => <Board kind="corpSovereignty" sizes={EVERY} />,
};
