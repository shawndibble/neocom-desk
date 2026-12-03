import { beforeEach, describe, expect, it, vi } from 'vitest';

const loadPlanetSystems = vi.fn();
const loadStargateSystems = vi.fn();
vi.mock('./loadSde', () => ({
  loadPlanetSystems: () => loadPlanetSystems(),
  loadStargateSystems: () => loadStargateSystems(),
}));

import { clearCelestialIndex, lookupPlanet, lookupStargate } from './celestials';

beforeEach(() => {
  clearCelestialIndex();
  loadPlanetSystems.mockResolvedValue({ 30000142: [40009077, 2016, 1, 40009078, 11, 2] });
  loadStargateSystems.mockResolvedValue({
    30000142: [50001248, 30000140, -4067658424, -710585180, 1],
  });
});

describe('baked celestials', () => {
  it('finds a planet with its system, type and celestial index', async () => {
    expect(await lookupPlanet(40009078)).toEqual({
      systemId: 30000142,
      typeId: 11,
      celestialIndex: 2,
    });
    expect(await lookupPlanet(1)).toBeNull();
  });

  it('finds a stargate with its system, destination system and position in metres', async () => {
    expect(await lookupStargate(50001248)).toEqual({
      systemId: 30000142,
      destinationSystemId: 30000140,
      position: { x: -4067658424000, y: -710585180000, z: 1000 },
    });
  });

  it('answers undefined when the baked file fails to load', async () => {
    loadStargateSystems.mockRejectedValue(new Error('offline'));
    expect(await lookupStargate(50001248)).toBeUndefined();
  });
});
