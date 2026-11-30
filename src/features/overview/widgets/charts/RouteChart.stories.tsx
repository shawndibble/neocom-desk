import type { ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { WidgetSize } from '../kinds';
import { Chart } from './Chart';
import type { RouteChartModel, RouteLabels, RouteSystem } from './types';

const meta = {
  title: 'overview/charts/RouteChart',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const hop = (name: string, security: number, kills?: number, flag?: string): RouteSystem => ({
  key: name,
  name,
  security,
  ...(kills === undefined ? {} : { kills }),
  ...(flag === undefined ? {} : { flag }),
});

const JITA_AMARR: RouteSystem[] = [
  hop('Jita', 0.95, 2),
  hop('Perimeter', 0.95, 1),
  hop('Urlen', 0.96),
  hop('Sirppala', 0.84),
  hop('Inaro', 0.88),
  hop('Kaaputenen', 0.76),
  hop('Uedama', 0.5, 4, 'Gank chokepoint'),
  hop('Madirmilire', 0.53, 1),
  hop('Ashab', 0.6),
  hop('Amarr', 1, 3),
];

const AMARR_NULL: RouteSystem[] = [
  hop('Amarr', 1, 2),
  hop('Sarum Prime', 1),
  hop('Hadonoo', 0.65),
  hop('Kador Prime', 0.92),
  hop('Kehour', 0.79),
  hop('Nakah', 0.57),
  hop('Sasta', 0.54),
  hop('Hakonen', 0.89),
  hop('Nourvukaiken', 0.82),
  hop('Tama', 0.3, 14, 'Gate camp'),
  hop('Kedama', 0.4, 3),
  hop('Hirtamon', 0.48),
  hop('Hikkoken', 0.7),
  hop('Ahtulaima', 0.81),
  hop('Jita', 0.95, 2),
  hop('Perimeter', 0.95),
  hop('Urlen', 0.96),
  hop('Sirppala', 0.84),
  hop('Inaro', 0.88),
  hop('Kaaputenen', 0.76),
  hop('Ikao', 0.6),
  hop('Hatakani', 0.7),
  hop('Sivala', 0.56, 5, 'Gank chokepoint'),
  hop('Uedama', 0.5, 9, 'Gank chokepoint'),
  hop('Haatomo', 0.72),
  hop('Tannolen', 0.62),
  hop('Kaunokka', 0.55),
  hop('Eruka', 0.45),
  hop('Rancer', 0.4, 11, 'Gate camp'),
  hop('Miroitem', 0.47, 1),
  hop('Crielere', 0.9),
  hop('Algogille', 0.45),
  hop('Iyen-Oursta', 0.3, 2),
  hop('Amamake', 0.4, 6),
  hop('Auga', 0.3),
  hop('Ennur', 0.14),
  hop('Eszur', 0.2, 1),
  hop('Hek', 0.5),
  hop('EC-P8R', -0.08, 4),
  hop('J5A-IX', -0.12, 7),
  hop('9-VO0Q', -0.25),
  hop('Y-MPWL', -0.38, 2),
];

const kills = (systems: readonly RouteSystem[]) =>
  systems.reduce((sum, system) => sum + (system.kills ?? 0), 0);

const route = (systems: RouteSystem[], from: string, to: string): RouteChartModel => ({
  kind: 'route',
  systems,
  showKills: false,
  labels: 'ends',
  killsLabel: 'Kills, last hour',
  summary: `${from} to ${to}, ${systems.length - 1} jumps, ${kills(systems)} kills in the last hour.`,
});

const LADDER: { size: WidgetSize; width: string; labels: RouteLabels; showKills: boolean }[] = [
  { size: 'S', width: '13.75rem', labels: 'ends', showKills: false },
  { size: 'M', width: '18.75rem', labels: 'danger', showKills: false },
  { size: 'L', width: '27.5rem', labels: 'danger', showKills: true },
  { size: 'F', width: '100%', labels: 'all', showKills: true },
];

function Card({ title, width, children }: { title: string; width: string; children: ReactNode }) {
  return (
    <section
      className="grid min-w-0 max-w-full gap-2 rounded border border-line bg-panel p-3"
      style={{ width }}
    >
      <h3 className="text-xs font-semibold text-text">{title}</h3>
      {children}
    </section>
  );
}

function Sizes({ title, model }: { title: string; model: RouteChartModel }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] justify-items-start gap-4 bg-bg p-4">
      {LADDER.map(({ size, width, labels, showKills }) => (
        <Card key={size} title={`${title} · ${size}`} width={width}>
          <Chart model={{ ...model, labels, showKills }} size={size} />
        </Card>
      ))}
    </div>
  );
}

export const JitaToAmarr: Story = {
  render: () => <Sizes title="Route safety" model={route(JITA_AMARR, 'Jita', 'Amarr')} />,
};

export const AmarrToNull: Story = {
  render: () => <Sizes title="Route safety" model={route(AMARR_NULL, 'Amarr', 'Y-MPWL')} />,
};
