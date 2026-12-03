import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { JUMP_BUCKETS, bucketOf } from '@/engine/starMap/countScale';
import type { StarMapModel } from '@/engine/starMap/model';
import securityLayer from './layers/securityLayer';
import { defineLayer, type LayerData, type MapLayer } from './layers/types';
import { MapLegend } from './MapLegend';
import { StarMap } from './StarMap';
import type { MapViewMode } from './starMapContext';
import { useStarMapModel } from './useStarMapModel';

function seeded(n: number): number {
  let h = n ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const samples = new WeakMap<StarMapModel, { layer: MapLayer; data: LayerData<unknown> }>();

function sampleJumps(model: StarMapModel) {
  const cached = samples.get(model);
  if (cached) return cached;
  const values = new Map(
    model.systems.map((s) => {
      const top = s.security >= 0.45 ? 3000 : s.security > 0 ? 300 : 80;
      return [s.id, seeded(s.id) < 0.2 ? 0 : Math.round(top ** seeded(s.id + 7))];
    })
  );
  const data: LayerData<number> = {
    values,
    fetchedAt: new Date(Date.UTC(2026, 11, 1, 12)),
    status: 'ready',
  };
  const layer = defineLayer<number>({
    id: 'sample-jumps',
    order: 99,
    labelKey: 'travel.starMap.layer.security',
    load: () => Promise.resolve(data),
    dot: (_s, v = 0) => {
      const step = bucketOf(v, JUMP_BUCKETS);
      return {
        fill: JUMP_BUCKETS[step].color,
        r: 2 + step * 0.55,
        glow: step >= JUMP_BUCKETS.length - 2,
      };
    },
    figure: (_s, v) => (v ? { text: String(v) } : null),
    heat: (_s, v = 0) => {
      const step = bucketOf(v, JUMP_BUCKETS);
      return v ? { color: JUMP_BUCKETS[step].color, step } : null;
    },
    legend: () => JUMP_BUCKETS.map((b) => ({ color: b.color, label: b.label })),
  });
  const sample = { layer, data: data as LayerData<unknown> };
  samples.set(model, sample);
  return sample;
}

const SECURITY_DATA: LayerData<unknown> = {
  values: new Map(),
  fetchedAt: null,
  status: 'ready',
};

function Harness({
  count,
  selected = null,
  view = '2d',
}: {
  count: boolean;
  selected?: number | null;
  view?: MapViewMode;
}) {
  const load = useStarMapModel();
  return load.status === 'ready' ? (
    <MapHarness model={load.data} count={count} selected={selected} view={view} />
  ) : null;
}

function MapHarness({
  model,
  count,
  selected,
  view,
}: {
  model: StarMapModel;
  count: boolean;
  selected: number | null;
  view: MapViewMode;
}) {
  const [selectedId, setSelectedId] = useState<number | null>(selected);
  const [mode, setMode] = useState(view);
  const { layer, data } = count
    ? sampleJumps(model)
    : { layer: securityLayer, data: SECURITY_DATA };
  return (
    <div className="space-y-2 p-4">
      <StarMap
        className="h-[calc(100dvh-8rem)] min-h-[24rem]"
        model={model}
        view={mode}
        onViewChange={setMode}
        layer={layer}
        data={data}
        selectedId={selectedId}
        onSelect={setSelectedId}
        homeId={30000142}
        footer={<MapLegend layer={layer} data={data} />}
      />
    </div>
  );
}

const meta = {
  title: 'travel/StarMap',
  component: Harness,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Security: Story = { args: { count: false } };

export const CountLayerWithClouds: Story = { args: { count: true } };

export const SelectedSystem: Story = { args: { count: false, selected: 30000142 } };

export const ThreeD: Story = { args: { count: true, view: '3d' } };
