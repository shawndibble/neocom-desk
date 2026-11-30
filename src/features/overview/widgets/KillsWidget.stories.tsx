import type { ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { Widget } from './Widget';
import { KIND_BUILDERS } from './data/kindModels';
import type { KillsEntry, KillsWidgetData } from './data/kindLoaders';
import type { BuildContext } from './data/types';
import { GRID_GAP, flexRule } from './gridStyle';
import type { WidgetSize, WidgetView } from './kinds';

const meta = {
  title: 'overview/KillsWidget',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const NOW = Date.UTC(2026, 10, 29, 8, 0);
const SHIPS = [626, 22456, 11993, 12034];
const FLOWN = [22456, 22456, 11993, 626, 22456, 17738];
const EVENING = [19, 20, 21, 21, 22, 22, 23, 0, 18, 20];

function entries(): KillsEntry[] {
  const out: KillsEntry[] = [];
  for (let i = 0; i < 64; i++) {
    const day = (i * 7) % 29;
    const weekday = new Date(NOW - day * DAY_MS).getUTCDay();
    const weekend = weekday === 0 || weekday === 6;
    if (!weekend && i % 3 === 0) continue;
    const hour = EVENING[(i * 3) % EVENING.length]!;
    const dayStart = Math.floor((NOW - day * DAY_MS) / DAY_MS) * DAY_MS;
    const timeMs = Math.min(NOW - HOUR_MS, dayStart + hour * HOUR_MS + ((i * 11) % 50) * 60_000);
    const loss = i % 9 === 4;
    out.push({
      characterId: 91,
      killmailId: 1000 + i,
      side: loss ? 'loss' : 'kill',
      timeMs,
      systemId: 30002187,
      shipTypeId: SHIPS[i % SHIPS.length]!,
      flownTypeId: loss ? SHIPS[i % SHIPS.length]! : FLOWN[i % FLOWN.length]!,
      value: loss ? 180_000_000 : 40_000_000 + ((i * 37) % 9) * 25_000_000,
    });
  }
  return out.sort((a, b) => b.timeMs - a.timeMs);
}

const DATA: KillsWidgetData = {
  entries: entries(),
  reach: { 91: null },
  failedIds: [],
  trackedIds: [91],
  systemNames: new Map([[30002187, 'Amarr']]),
  typeNames: new Map([
    [626, 'Vexor'],
    [22456, 'Sabre'],
    [11993, 'Cerberus'],
    [12034, 'Hound'],
    [17738, 'Machariel'],
  ]),
  fetchedAt: new Date(NOW),
};

function Board({ sizes, view }: { sizes: WidgetSize[]; view: WidgetView }): ReactNode {
  const { t } = useTranslation();
  const built = KIND_BUILDERS.kills!({ kills: { data: DATA, error: false, loading: false } }, {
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
              widget={{ id: size, kind: 'kills', size, view, scope: 'header', showOnPhone: true }}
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
