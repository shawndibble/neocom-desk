import type { ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui';
import type { MemberActivity } from '@/engine/corp/members';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { Widget } from './Widget';
import type { CorpMembersFeed } from './data/corpFeeds';
import { corpMembers } from './data/corpPeopleModels';
import type { BuildContext, Feeds } from './data/types';
import { GRID_GAP, flexRule } from './gridStyle';
import type { WidgetSize, WidgetView } from './kinds';

const meta = {
  title: 'overview/CorpMembersWidget',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const NOW = Date.UTC(2026, 10, 29, 20, 0);
const EVENING = [18, 19, 19, 20, 20, 20, 21, 21, 22, 23, 1, 2, 12, 14];
const AGES = [0, 0, 0, 1, 2, 3, 4, 6, 9, 12, 18, 25, 40, 70, 120];

function roster(): MemberActivity[] {
  return Array.from({ length: 64 }, (_, i) => {
    const days = AGES[(i * 7) % AGES.length]!;
    const hour = EVENING[(i * 5 + (i >> 2)) % EVENING.length]!;
    const dayStart = Math.floor((NOW - days * DAY_MS) / DAY_MS) * DAY_MS;
    const logonMs = Math.min(NOW - HOUR_MS, dayStart + hour * HOUR_MS);
    const unknown = i % 21 === 20;
    return {
      characterId: 2_100_000 + i,
      logonMs: unknown ? null : logonMs,
      logoffMs: unknown ? null : Math.min(NOW, logonMs + 2 * HOUR_MS),
      startMs: NOW - (30 + i * 11) * DAY_MS,
      shipTypeId: null,
      locationId: null,
    };
  });
}

const FEED: CorpMembersFeed = {
  readable: true,
  needsReauth: false,
  fetchedAt: new Date(NOW),
  fromCache: false,
  members: roster(),
  diff: { joined: [2_100_001, 2_100_002], left: [2_199_999] },
  names: new Map([
    [2_100_001, 'Aria Nox'],
    [2_100_002, 'Jin Maro'],
    [2_199_999, 'Tessa Vorn'],
  ]),
  darkAfterDays: 30,
  loadedAt: NOW,
};

function recordedLogons(days: number): number[] {
  const logons: number[] = [];
  for (let day = 0; day < days; day++) {
    const dayStart = Math.floor((NOW - day * DAY_MS) / DAY_MS) * DAY_MS;
    const weekday = new Date(dayStart).getUTCDay();
    const weekend = weekday === 0 || weekday === 6;
    const count = (weekend ? 26 : 14) + ((day * 7) % 9);
    for (let i = 0; i < count; i++) {
      const hour = EVENING[(day * 3 + i * 5) % EVENING.length]!;
      const at = dayStart + hour * HOUR_MS + ((i * 13) % 60) * 60_000;
      if (at < NOW) logons.push(at);
    }
  }
  return logons.sort((a, b) => a - b);
}

const recorded = (days: number): CorpMembersFeed => ({
  ...FEED,
  logins: [{ corporationId: 98_000_001, since: NOW - days * DAY_MS, logons: recordedLogons(days) }],
});

function Board({
  sizes,
  view,
  feed = FEED,
}: {
  sizes: WidgetSize[];
  view: WidgetView;
  feed?: CorpMembersFeed;
}): ReactNode {
  const { t } = useTranslation();
  const built = corpMembers(
    { corpMembers: { data: feed, error: false, loading: false } } as Feeds,
    {
      t,
      now: NOW,
      zone: 'UTC',
      range: 30,
      activeCharacterId: 91,
      scopeAll: false,
      notTrainingAlert: false,
    } as BuildContext
  );
  return (
    <div className="mx-auto grid max-w-page gap-3 px-4 pt-3 pb-8">
      <PageHeader title="Corp Board" />
      <div className="flex flex-wrap items-start" style={{ gap: GRID_GAP }}>
        {sizes.map((size) => (
          <div key={size} style={flexRule(size, false)}>
            <Widget
              widget={{
                id: size,
                kind: 'corpMembers',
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
export const RecordedLoginsEverySize: Story = {
  render: () => <Board sizes={['S', 'M', 'L', 'F']} view="chart" feed={recorded(30)} />,
};
export const HistoryBuildingEverySize: Story = {
  render: () => <Board sizes={['L', 'F']} view="chart" feed={recorded(3)} />,
};
