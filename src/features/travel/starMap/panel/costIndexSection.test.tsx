import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import { layerById } from '../layers/registry';
import type { LayerData } from '../layers/types';
import type { MapTrip } from '../starMapContext';
import CostIndexSection from './costIndexSection';

const nearby = vi.fn();
vi.mock('@/features/industry/useCheaperNearbySystems', () => ({
  useCheaperNearbySystems: (...args: unknown[]) => nearby(...args),
}));

const system = { id: 30000142, name: 'Jita', security: 0.9 } as MapSystem;
const ready = (values: Map<number, number | null>): LayerData<unknown> => ({
  values,
  fetchedAt: null,
  status: 'ready',
});
const props = (layerId: string, data: LayerData<unknown>) => ({
  system,
  model: {} as StarMapModel,
  layer: layerById(layerId),
  data,
  trip: {} as MapTrip,
});

describe('Cost index panel section', () => {
  it('names the cheapest eligible system nearby, its jumps and its index', () => {
    nearby.mockReturnValue([
      { id: 30000144, name: 'Perimeter', security: 0.9, jumps: 1, index: 0.012, npcStation: true },
    ]);
    render(<CostIndexSection {...props('reactionCost', ready(new Map([[system.id, 0.05]])))} />);
    expect(screen.getByText('Cheaper nearby: Perimeter · 1 jump · 1.20%')).toBeInTheDocument();
    expect(nearby).toHaveBeenLastCalledWith(system.id, 'reaction', 0.05);
  });

  it('hides when nothing nearby is cheaper, the system cannot run the job, or another layer is shown', () => {
    nearby.mockReturnValue([]);
    const { container, rerender } = render(
      <CostIndexSection {...props('manufacturingCost', ready(new Map([[system.id, 0.05]])))} />
    );
    expect(container).toBeEmptyDOMElement();

    nearby.mockClear();
    rerender(
      <CostIndexSection {...props('manufacturingCost', ready(new Map([[system.id, null]])))} />
    );
    rerender(<CostIndexSection {...props('security', ready(new Map([[system.id, 0.05]])))} />);
    rerender(<CostIndexSection {...props('npcJobFee', ready(new Map([[system.id, 0.0925]])))} />);
    expect(nearby).not.toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });
});
