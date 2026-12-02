import { describe, expect, it } from 'vitest';
import { MINUTE_MS } from '@/lib/age';
import { gateExits, gateKillInputs, gateKills, type Stargate } from './gateKills';

const NOW = Date.parse('2026-12-01T12:00:00Z');
const ARNSTUR: Stargate = {
  destinationId: 30002064,
  destinationName: 'Arnstur',
  position: { x: -1017580707840, y: -65788600320, z: -1400259010560 },
};
const HEK: Stargate = {
  destinationId: 30002063,
  destinationName: 'Hek',
  position: { x: ARNSTUR.position.x + 400_000, y: ARNSTUR.position.y, z: ARNSTUR.position.z },
};

function killAt(gate: Stargate, offsetM: number, minutesAgo: number) {
  return {
    time: NOW - minutesAgo * MINUTE_MS,
    position: { x: gate.position.x + offsetM, y: gate.position.y, z: gate.position.z },
  };
}

describe('gateKills', () => {
  it('counts kills within 300 km of a gate in the last 30 minutes, with the newest age', () => {
    const kills = [
      killAt(ARNSTUR, 5_000, 2),
      killAt(ARNSTUR, -250_000, 12),
      killAt(ARNSTUR, 0, 29),
    ];
    expect(gateKills(kills, [ARNSTUR], NOW)).toEqual([
      { destinationId: 30002064, destinationName: 'Arnstur', kills: 3, newestAgeMs: 2 * MINUTE_MS },
    ]);
  });

  it('leaves out kills older than 30 minutes and kills past 300 km of every gate', () => {
    const kills = [killAt(ARNSTUR, 0, 31), killAt(ARNSTUR, -300_001, 1), killAt(ARNSTUR, 0, 4)];
    expect(gateKills(kills, [ARNSTUR], NOW)).toEqual([
      { destinationId: 30002064, destinationName: 'Arnstur', kills: 1, newestAgeMs: 4 * MINUTE_MS },
    ]);
  });

  it('gives a kill in reach of two gates to the nearer one only', () => {
    const kills = [killAt(ARNSTUR, 150_000, 1), killAt(ARNSTUR, 250_000, 3)];
    expect(gateKills(kills, [ARNSTUR, HEK], NOW)).toEqual([
      { destinationId: 30002064, destinationName: 'Arnstur', kills: 1, newestAgeMs: MINUTE_MS },
      { destinationId: 30002063, destinationName: 'Hek', kills: 1, newestAgeMs: 3 * MINUTE_MS },
    ]);
  });

  it('skips kills with no position and lists only gates with kills, most kills first', () => {
    const kills = [
      { time: NOW, position: undefined },
      killAt(HEK, 0, 1),
      killAt(HEK, 1_000, 2),
      killAt(ARNSTUR, 0, 1),
    ];
    expect(gateKills(kills, [ARNSTUR, HEK], NOW).map((g) => [g.destinationName, g.kills])).toEqual([
      ['Hek', 2],
      ['Arnstur', 1],
    ]);
    expect(gateKills([], [ARNSTUR], NOW)).toEqual([]);
  });
});

describe('gateExits', () => {
  it('maps each system to the systems the trip leaves it for by gate', () => {
    const rows = [
      { systemId: 1, entry: null },
      { systemId: 2, entry: { kind: 'gate' as const } },
      { systemId: 3, entry: { kind: 'bridge' as const } },
      { systemId: 4, entry: { kind: 'hole' as const } },
      { systemId: 5, entry: { kind: 'jump' as const } },
      { systemId: 6, entry: { kind: 'gate' as const } },
      { systemId: 1, entry: { kind: 'gate' as const } },
    ];
    expect(gateExits(rows)).toEqual(
      new Map([
        [1, new Set([2])],
        [5, new Set([6])],
        [6, new Set([1])],
      ])
    );
  });
});

describe('gateKillInputs', () => {
  const gate = (systemId: number, to: number) => ({
    system_id: systemId,
    name: `Stargate (${to})`,
    destination: { system_id: to },
    position: ARNSTUR.position,
  });
  const kill = (locationId: number | null) => ({ locationId });
  const names = new Map([[30002064, 'Arnstur']]);

  it("pairs each system's kills with the gates they sat at, named by the map or the gate", () => {
    const out = gateKillInputs(
      new Map([[1, [kill(50), kill(50), kill(51), kill(null), kill(60)]]]),
      new Map([
        [50, gate(1, 30002064)],
        [51, gate(1, 30002999)],
        [52, gate(2, 30002064)],
      ]),
      (id) => names.get(id)
    );
    expect(out.get(1)?.kills).toHaveLength(5);
    expect(out.get(1)?.gates.map((g) => g.destinationName)).toEqual([
      'Arnstur',
      'Stargate (30002999)',
    ]);
  });

  it("skips a gate in another system and is unknown when kills or a needed gate didn't load", () => {
    const gates = new Map([
      [50, gate(2, 30002064)],
      [51, null],
    ]);
    const out = gateKillInputs(
      new Map([
        [1, [kill(50)]],
        [2, null],
        [3, [kill(51)]],
      ]),
      gates,
      () => undefined
    );
    expect(out.get(1)?.gates).toEqual([]);
    expect(out.get(2)).toBeNull();
    expect(out.get(3)).toBeNull();
  });
});
