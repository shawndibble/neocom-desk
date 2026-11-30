import type { ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui';
import type { Contract } from '@/esi/endpoints';
import { summarizeContractsBoard } from '@/engine/contracts/contractsBoard';
import type { MercenaryDenRow } from '@/features/character/mercenaryDens';
import type { JumpTimersWidgetData } from '@/features/character/jumpTimers';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import type { ContractsBoardData } from '../data/boardData';
import { Widget } from './Widget';
import { buildView, allKindIds, ensureBuilders } from './data/models';
import type { BuildContext, Feeds } from './data/types';
import { GRID_GAP, flexRule } from './gridStyle';
import type { WidgetSize } from './kinds';

const meta = {
  title: 'overview/TimerWidgets',
  parameters: { layout: 'fullscreen' },
  loaders: [() => ensureBuilders(allKindIds())],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const NOW = Date.UTC(2026, 10, 30, 8, 0);
const at = (hours: number) => NOW + hours * HOUR_MS;
const iso = (ms: number) => new Date(ms).toISOString();
const ok = <T,>(data: T) => ({ data, error: false, loading: false });
const EVERY: WidgetSize[] = ['S', 'M', 'L', 'F'];

const JUMP: JumpTimersWidgetData = {
  clone: { state: 'read', endsAt: at(14), startsAt: at(-5) },
  fatigue: { state: 'read', endsAt: at(3.5), startsAt: at(-1.5) },
  fetchedAt: new Date(NOW),
};

const den = (over: Partial<MercenaryDenRow>): MercenaryDenRow => ({
  key: '1:10',
  id: 10,
  characterId: 1,
  characterName: 'Kira Vos',
  planetId: 40000001,
  planetName: 'Efa VII',
  systemId: 30000142,
  state: 'running',
  reinforcedUntilMs: null,
  anarchyLevel: 1,
  developmentLevel: 2,
  developmentAmount: 74,
  anarchyAmount: 40,
  skyhookOwnerId: 98000001,
  infomorphs: 184,
  operations: [],
  operationsRead: true,
  ...over,
});

const DENS: MercenaryDenRow[] = [
  den({ state: 'reinforced', reinforcedUntilMs: at(16) }),
  den({
    key: '1:11',
    id: 11,
    planetName: 'X-7OMU IV',
    systemId: 30000143,
    anarchyLevel: 2,
    operations: [
      { state: 'available', expiresMs: at(6) },
      { state: 'started', expiresMs: at(52) },
    ],
  }),
  den({
    key: '2:20',
    id: 20,
    characterId: 2,
    characterName: 'Toma Reyes',
    planetName: 'Kador III',
    systemId: 30000144,
    operations: [{ state: 'available', expiresMs: at(30) }],
  }),
  den({
    key: '2:21',
    id: 21,
    characterId: 2,
    characterName: 'Toma Reyes',
    planetName: 'Ashab V',
    systemId: 30000145,
    operations: [{ state: 'available', expiresMs: at(100) }],
  }),
];

const densFeed = (rows: MercenaryDenRow[], granted: number[]): Feeds => ({
  mercenaryDens: ok({
    rows,
    granted,
    failed: [],
    jumps: new Map([
      [30000142, 4],
      [30000143, 9],
      [30000144, 2],
      [30000145, 6],
    ]),
    systemNames: new Map([
      [30000142, 'Efa'],
      [30000143, 'X-7OMU'],
      [30000144, 'Kador'],
      [30000145, 'Ashab'],
    ]),
    ownerNames: new Map([[98000001, 'Ashfall Holdings']]),
    fetchedAt: new Date(NOW),
  }),
});

const ME = 1;
const contract = (id: number, over: Partial<Contract>): Contract =>
  ({
    contract_id: id,
    issuer_id: ME,
    issuer_corporation_id: 1,
    assignee_id: 0,
    acceptor_id: 0,
    type: 'item_exchange',
    status: 'outstanding',
    for_corporation: false,
    availability: 'public',
    date_issued: iso(NOW - 3 * DAY_MS),
    date_expired: iso(NOW + 11 * DAY_MS),
    ...over,
  }) as Contract;

const haul = (id: number, acceptedHoursAgo: number, days: number, over: Partial<Contract> = {}) =>
  contract(id, {
    type: 'courier',
    status: 'in_progress',
    issuer_id: 42,
    acceptor_id: ME,
    date_accepted: iso(at(-acceptedHoursAgo)),
    days_to_complete: days,
    reward: 18_000_000,
    collateral: 420_000_000,
    ...over,
  });

const CONTRACTS: Contract[] = [
  haul(1, 20, 1),
  haul(2, 30, 3),
  contract(3, { title: 'Caracal Navy Issue', price: 42_000_000 }),
  contract(4, {
    title: 'Ore haul offer',
    type: 'courier',
    date_issued: iso(NOW - DAY_MS),
    date_expired: iso(NOW + 5 * DAY_MS),
    reward: 9_000_000,
  }),
  contract(5, { title: 'Moon goo bundle', price: 610_000_000, date_expired: iso(at(20)) }),
];

const ROUTES: Record<number, readonly [string, string]> = {
  1: [
    'Jita IV - Moon 4 - Caldari Navy Assembly Plant',
    'Amarr VIII (Oris) - Emperor Family Academy',
  ],
  2: ['Efa - Athanor Moon Drill', 'Kador - Raitaru Yard'],
};

const contractsFeed = (
  contracts: Contract[],
  pilots: number | Set<number>
): ContractsBoardData => ({
  summary: summarizeContractsBoard(contracts, pilots, NOW),
  route: null,
  routes: ROUTES,
  needsReauth: false,
  fetchedAt: new Date(NOW),
});

function Board({
  kind,
  feeds,
  sizes = EVERY,
  scopeAll = false,
}: {
  kind: string;
  feeds: Feeds;
  sizes?: WidgetSize[];
  scopeAll?: boolean;
}): ReactNode {
  const { t } = useTranslation();
  const built = buildView(kind, feeds, {
    t,
    now: NOW,
    zone: 'UTC',
    range: 30,
    activeCharacterId: 1,
    scopeAll,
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

export const JumpTimersEverySize: Story = {
  render: () => <Board kind="jumpTimers" feeds={{ jumpTimers: ok(JUMP) }} />,
};
export const JumpTimersOneRunning: Story = {
  render: () => (
    <Board
      kind="jumpTimers"
      feeds={{ jumpTimers: ok({ ...JUMP, fatigue: { state: 'read', endsAt: null } }) }}
    />
  ),
};
export const DensEverySize: Story = {
  render: () => <Board kind="mercenaryDens" feeds={densFeed(DENS.slice(0, 2), [1])} />,
};
export const DensAllCharacters: Story = {
  render: () => <Board kind="mercenaryDens" feeds={densFeed(DENS, [1, 2])} scopeAll />,
};
export const DensOneDen: Story = {
  render: () => <Board kind="mercenaryDens" feeds={densFeed(DENS.slice(0, 1), [1])} />,
};
export const ContractsEverySize: Story = {
  render: () => <Board kind="contracts" feeds={{ contracts: ok(contractsFeed(CONTRACTS, ME)) }} />,
};
export const ContractsAllCharacters: Story = {
  render: () => (
    <Board
      kind="contracts"
      feeds={{ contractsAll: ok(contractsFeed(CONTRACTS, new Set([ME, 2]))) }}
      scopeAll
    />
  ),
};
export const ContractsOneContract: Story = {
  render: () => (
    <Board kind="contracts" feeds={{ contracts: ok(contractsFeed(CONTRACTS.slice(0, 1), ME)) }} />
  ),
};
export const Phone: Story = {
  render: () => (
    <>
      <Board kind="jumpTimers" feeds={{ jumpTimers: ok(JUMP) }} sizes={['S', 'M', 'L']} />
      <Board kind="mercenaryDens" feeds={densFeed(DENS, [1, 2])} sizes={['M', 'L']} scopeAll />
      <Board
        kind="contracts"
        feeds={{ contracts: ok(contractsFeed(CONTRACTS, ME)) }}
        sizes={['S', 'M', 'L']}
      />
    </>
  ),
  globals: { viewport: { value: 'mobile1', isRotated: false } },
};
