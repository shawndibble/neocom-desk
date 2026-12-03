import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { HOUR_MS } from '@/lib/age';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import { layerById } from '../layers/registry';
import type { LayerData } from '../layers/types';
import type { MapTrip } from '../starMapContext';
import type { NearestPilotLine } from './nearestPilotData';
import NearestPilotSection from './nearestPilotSection';

const NOW = Date.parse('2026-12-03T12:00:00Z');
const load = vi.hoisted(() => vi.fn());
const basis = vi.hoisted(() => ({ rules: {}, network: {}, key: 'shortest', hydrated: true }));
vi.mock('./nearestPilotData', () => ({ loadNearestPilot: load }));
vi.mock('@/features/route/jumpBasis', () => ({ useSharedJumpBasis: () => basis }));
vi.mock('@/features/character/useCharacters', () => ({
  useCharacterNames: () =>
    new Map([
      [1, 'Pilot A'],
      [2, 'Pilot B'],
    ]),
}));
vi.mock('@/lib/ticker', () => ({ useTicker: () => NOW }));

const system = { id: 30000142, name: 'Jita', security: 0.9 } as MapSystem;
const props = {
  system,
  model: {} as StarMapModel,
  layer: layerById('security'),
  data: { values: new Map(), fetchedAt: null, status: 'ready' } as LayerData<unknown>,
  trip: {} as MapTrip,
};

function show(line: NearestPilotLine | null) {
  load.mockResolvedValue(line);
  return render(<NearestPilotSection {...props} />, { wrapper: MemoryRouter });
}

afterEach(() => load.mockReset());

describe('Nearest pilot panel section', () => {
  it('says Here when a Character is already in the system', async () => {
    show({ kind: 'character', characterId: 1, systemId: system.id, jumps: 0, systemName: null });
    expect((await screen.findByText('Pilot A')).closest('p')).toHaveTextContent(
      'Nearest pilot Pilot A · Here'
    );
  });

  it('names the closest Character and their jumps, linking the Character', async () => {
    show({ kind: 'character', characterId: 2, systemId: 30002510, jumps: 4, systemName: null });
    const name = await screen.findByText('Pilot B');
    expect(name.closest('a')).not.toBeNull();
    expect(name.closest('p')).toHaveTextContent('Nearest pilot Pilot B · 4 jumps');
    expect(load).toHaveBeenCalledWith(system.id, [1, 2], { rules: {}, network: {} });
  });

  it('names a closer jump clone, its system and when the clone jump is ready', async () => {
    show({
      kind: 'clone',
      characterId: 1,
      systemId: 30002659,
      readyAt: NOW + 6 * HOUR_MS,
      jumps: 2,
      systemName: 'Dodixie',
    });
    expect(await screen.findByText(/via clone/)).toHaveTextContent(
      'Nearest pilot Pilot A · via clone in Dodixie · 2 jumps · clone jump ready in 6h'
    );
  });

  it('says a clone jump is ready when the cooldown is over', async () => {
    show({
      kind: 'clone',
      characterId: 1,
      systemId: 30002659,
      readyAt: null,
      jumps: 1,
      systemName: 'Dodixie',
    });
    expect(await screen.findByText(/via clone/)).toHaveTextContent(
      'Pilot A · via clone in Dodixie · 1 jump · clone jump ready'
    );
  });

  it('shows nothing when no pilot or clone is known', async () => {
    const { container } = show(null);
    await vi.waitFor(() => expect(load).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
