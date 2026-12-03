import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo, useState } from 'react';
import { SegmentedControl } from '@/components/ui';
import { lerpColor } from '@/engine/securityStatus';
import { buildStarMapModel, type StarMapModel } from '@/engine/starMap/model';
import { memoizeAsync } from '@/lib/memoizeAsync';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import {
  loadSolarSystemJumps,
  loadSolarSystems,
  loadStarMap,
  loadSystemPositions,
} from '@/sde/loadMarketSde';
import type { StarMapData } from '@/sde/marketTypes';
import { MAP_BG } from '@/features/travel/starMap/canvasKit';
import securityLayer from '@/features/travel/starMap/layers/securityLayer';
import type { LayerData, MapLayer } from '@/features/travel/starMap/layers/types';
import { MapLegend } from '@/features/travel/starMap/MapLegend';
import { StarMap } from '@/features/travel/starMap/StarMap';
import { NewComponent } from './NewComponent';

type Mode = '2d' | '3d';

interface View {
  tilt: number;
  yaw: number;
  mix: number;
}

const DEG = Math.PI / 180;
const FIT_VIEW: View = { tilt: 45 * DEG, yaw: 0, mix: 1 };
const HALFWAY: View = { tilt: 0, yaw: 0, mix: 0.5 };
const DEPTH_STEPS = 4;
const DEPTH_SIZE = [0.6, 0.75, 0.9, 1.1];
const DEPTH_FADE = [0.35, 0.55, 0.8, 1];

const SECURITY_DATA: LayerData<unknown> = { values: new Map(), fetchedAt: null, status: 'ready' };

const loadInputs = memoizeAsync(() =>
  Promise.all([loadStarMap(), loadSolarSystems(), loadSolarSystemJumps(), loadSystemPositions()])
);

function rgbOf(color: string) {
  if (color.startsWith('#')) {
    const n = parseInt(color.slice(1), 16);
    return { r: n >> 16, g: (n >> 8) & 255, b: n & 255 };
  }
  const [r, g, b] = (color.match(/\d+(\.\d+)?/g) ?? ['0', '0', '0']).map(Number);
  return { r, g, b };
}

function project(starMap: StarMapData, positions: readonly number[], view: View) {
  const at = new Map<number, [number, number, number]>();
  for (let i = 0; i < positions.length; i += 4)
    at.set(positions[i], [positions[i + 1], positions[i + 2], positions[i + 3]]);
  const pts: { sx: number; sy: number; d: number }[] = [];
  for (let i = 0; i < starMap.systems.length; i += 4) {
    const [x, y, z] = at.get(starMap.systems[i]) ?? [0, 0, 0];
    const xr = x * Math.cos(view.yaw) - z * Math.sin(view.yaw);
    const zr = x * Math.sin(view.yaw) + z * Math.cos(view.yaw);
    pts.push({
      sx: xr,
      sy: -zr * Math.cos(view.tilt) - y * Math.sin(view.tilt),
      d: y * Math.cos(view.tilt) - zr * Math.sin(view.tilt),
    });
  }
  const range = (k: 'sx' | 'sy' | 'd') => {
    const v = pts.map((p) => p[k]);
    return [Math.min(...v), Math.max(...v)];
  };
  const [x0, x1] = range('sx');
  const [y0, y1] = range('sy');
  const [d0, d1] = range('d');
  const span = Math.max(x1 - x0, y1 - y0);
  const padX = (span - (x1 - x0)) / 2;
  const padY = (span - (y1 - y0)) / 2;
  const systems = [...starMap.systems];
  const step = new Map<number, number>();
  pts.forEach((p, n) => {
    const i = n * 4;
    const tx = ((p.sx - x0 + padX) / span) * starMap.size;
    const ty = ((p.sy - y0 + padY) / span) * starMap.size;
    systems[i + 1] = Math.round(systems[i + 1] + (tx - systems[i + 1]) * view.mix);
    systems[i + 2] = Math.round(systems[i + 2] + (ty - systems[i + 2]) * view.mix);
    const depth = d1 > d0 ? (p.d - d0) / (d1 - d0) : 1;
    step.set(starMap.systems[i], Math.min(DEPTH_STEPS - 1, Math.floor(depth * DEPTH_STEPS)));
  });
  return { data: { ...starMap, systems }, step };
}

function depthLayer(base: MapLayer, step: ReadonlyMap<number, number>): MapLayer {
  const bg = rgbOf(MAP_BG);
  return {
    ...base,
    dot: (s, v) => {
      const dot = base.dot(s, v);
      const k = step.get(s.id) ?? DEPTH_STEPS - 1;
      return {
        ...dot,
        r: dot.r * DEPTH_SIZE[k],
        fill: dot.fill && lerpColor(bg, rgbOf(dot.fill), DEPTH_FADE[k]),
      };
    },
  };
}

function useMockMap(view: View | null): { model: StarMapModel; layer: MapLayer } | null {
  const load = useAsyncLoad(loadInputs);
  return useMemo(() => {
    if (load.status !== 'ready') return null;
    const [starMap, systems, jumps, positions] = load.data;
    if (!view) return { model: buildStarMapModel(starMap, systems, jumps), layer: securityLayer };
    const { data, step } = project(starMap, positions, view);
    return {
      model: buildStarMapModel(data, systems, jumps),
      layer: view.mix === 1 ? depthLayer(securityLayer, step) : securityLayer,
    };
  }, [load, view]);
}

function GestureHint({ touch }: { touch: boolean }) {
  return (
    <div className="absolute top-2 left-1/2 -translate-x-1/2 bg-panel/90">
      <NewComponent name="3D gesture hint">
        <p className="text-sm whitespace-nowrap">
          {touch
            ? 'Drag to turn · Two fingers to move · Pinch to zoom'
            : 'Drag to turn · Shift+drag to move · Wheel to zoom'}
        </p>
      </NewComponent>
    </div>
  );
}

function Harness({
  initial,
  view = FIT_VIEW,
  hint = false,
  touch = false,
  selected = null,
}: {
  initial: Mode;
  view?: View;
  hint?: boolean;
  touch?: boolean;
  selected?: number | null;
}) {
  const [mode, setMode] = useState<Mode>(initial);
  const [selectedId, setSelectedId] = useState<number | null>(selected);
  const map = useMockMap(mode === '3d' ? view : null);
  if (!map) return null;
  return (
    <div className="space-y-2 p-4">
      <StarMap
        key={mode}
        className="h-[calc(100dvh-8rem)] min-h-[24rem]"
        model={map.model}
        layer={map.layer}
        data={SECURITY_DATA}
        selectedId={selectedId}
        onSelect={setSelectedId}
        footer={<MapLegend layer={map.layer} data={SECURITY_DATA} />}
      >
        {hint && mode === '3d' && <GestureHint touch={touch} />}
        <div className="absolute right-[3.75rem] bottom-2 rounded-xs bg-panel/90">
          <SegmentedControl
            size="sm"
            label="Map view"
            options={[
              { value: '2d', label: '2D' },
              { value: '3d', label: '3D' },
            ]}
            value={mode}
            onChange={setMode}
          />
        </div>
      </StarMap>
    </div>
  );
}

const meta = {
  title: 'mockups/StarMap3D',
  tags: ['!manifest'],
  component: Harness,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;
const phone = { viewport: { value: 'mobile1', isRotated: false } };

export const Toggle2D: Story = { args: { initial: '2d' } };

export const Fit3D: Story = { args: { initial: '3d', hint: true } };

export const Selected3D: Story = { args: { initial: '3d', selected: 30000142 } };

export const SwitchHalfway: Story = { args: { initial: '3d', view: HALFWAY } };

export const Phone3D: Story = { args: { initial: '3d', hint: true, touch: true }, globals: phone };
