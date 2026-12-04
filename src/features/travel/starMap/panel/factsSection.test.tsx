import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import { layerById } from '../layers/registry';
import type { LayerData } from '../layers/types';
import type { MapTrip } from '../starMapContext';
import FactsSection from './factsSection';

vi.mock('@/features/route/currentSystem', () => ({
  useCurrentSystem: () => ({ systemId: null, loaded: true }),
  useJumpRangeFilter: () => ({ jumps: null, jumpsStatus: 'idle' }),
}));
vi.mock('@/features/route/routeSafetyData', () => ({
  loadSystemActivity: () => new Promise(() => {}),
}));

const system = { id: 30000142, name: 'Jita', security: 0.9 } as MapSystem;
const props = (layerId: string, values: Map<number, unknown>) => ({
  system,
  model: {} as StarMapModel,
  layer: layerById(layerId),
  data: { values, fetchedAt: null, status: 'ready' } as LayerData<unknown>,
  trip: {} as MapTrip,
});

describe('Facts panel section', () => {
  it('leaves out the Security figure the panel header already shows', () => {
    render(<FactsSection {...props('security', new Map())} />);
    expect(screen.queryByText('Security')).toBeNull();
    expect(screen.getByText('Jumps from you')).toBeInTheDocument();
  });

  it('leaves out Jumps from you in the public view', () => {
    render(<FactsSection {...props('security', new Map())} publicView />);
    expect(screen.queryByText('Jumps from you')).toBeNull();
  });

  it("shows another layer's figure for the system", () => {
    render(<FactsSection {...props('manufacturingCost', new Map([[system.id, 0.05]]))} />);
    expect(screen.getByText(/^Manufacturing cost/)).toBeInTheDocument();
    expect(screen.getByText('5.00%')).toBeInTheDocument();
  });
});
