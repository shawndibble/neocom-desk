import type { ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui';
import { HOUR_MS } from '@/lib/age';
import { Widget } from './Widget';
import { KIND_BUILDERS } from './data/kindModels';
import type { RouteSafetySystem, RouteSafetyWidgetData } from './data/kindLoaders';
import type { BuildContext } from './data/types';
import { GRID_GAP, flexRule } from './gridStyle';
import type { WidgetSize, WidgetView } from './kinds';

const meta = {
  title: 'overview/RouteSafetyWidget',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const NOW = Date.UTC(2026, 10, 29, 20, 0);

const died = (n: number) => Array.from({ length: n }, (_, i) => NOW - ((i * 7) % 23) * HOUR_MS);

const hop = (
  systemId: number,
  name: string,
  security: number | null,
  kills: number | null = 0
): RouteSafetySystem => ({
  systemId,
  name,
  security,
  kills: kills === null ? null : died(kills),
});

const ROUTE: RouteSafetySystem[] = [
  hop(30003576, 'Efa', 0.4, 1),
  hop(30003577, 'Hama', 0.3, 4),
  hop(30002813, 'Tama', 0.3, 14),
  hop(30002814, 'Nourvukaiken', 0.8),
  hop(30002801, 'Hakonen', 0.9),
  hop(30002802, 'Sasta', 0.5),
  hop(30002803, 'Nakah', 0.6),
  hop(30002804, 'Kehour', 0.8, null),
  hop(30002805, 'Kador Prime', 0.9),
  hop(30002806, 'Hadonoo', 0.7),
  hop(30002768, 'Uedama', 0.5, 9),
  hop(30002765, 'Sivala', 0.6, 5),
  hop(30002766, 'Ikao', 0.6),
  hop(30002767, 'Hatakani', 0.7),
  hop(30000145, 'Inaro', 0.9),
  hop(30000146, 'Sirppala', 0.8),
  hop(30000144, 'Perimeter', 1, 2),
  hop(30000142, 'Jita', 0.9, 3),
];

const DATA: RouteSafetyWidgetData = {
  hasRoute: true,
  href: '/travel/route?from=30003576&stops=30000142',
  systems: ROUTE,
  raidable: [],
  fetchedAt: new Date(NOW),
};

function Board({ sizes, view }: { sizes: WidgetSize[]; view: WidgetView }): ReactNode {
  const { t } = useTranslation();
  const built = KIND_BUILDERS.routeSafety!(
    { routeSafety: { data: DATA, error: false, loading: false } },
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
      <PageHeader title="Overview" />
      <div className="flex flex-wrap items-start" style={{ gap: GRID_GAP }}>
        {sizes.map((size) => (
          <div key={size} style={flexRule(size, false)}>
            <Widget
              widget={{
                id: size,
                kind: 'routeSafety',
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
