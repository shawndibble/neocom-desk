import { MINUTE_MS } from '@/lib/age';

export const GATE_KILL_RANGE_M = 300_000;
export const GATE_KILL_RANGE_KM = GATE_KILL_RANGE_M / 1000;
export const GATE_KILL_WINDOW_MS = 30 * MINUTE_MS;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Stargate {
  destinationId: number;
  destinationName: string;
  position: Vec3;
}

export interface GateKills {
  destinationId: number;
  destinationName: string;
  kills: number;
  newestAgeMs: number;
}

export interface GateRecord {
  system_id: number;
  name: string;
  destination: { system_id: number };
  position: Vec3;
}

export function gateKillInputs<K extends { locationId: number | null }>(
  recent: ReadonlyMap<number, readonly K[] | null>,
  gates: ReadonlyMap<number, GateRecord | null>,
  nameOf: (systemId: number) => string | undefined
): Map<number, { kills: readonly K[]; gates: Stargate[] } | null> {
  const out = new Map<number, { kills: readonly K[]; gates: Stargate[] } | null>();
  for (const [systemId, kills] of recent) {
    const needed = [...new Set((kills ?? []).map((k) => k.locationId))].filter(
      (id): id is number => id !== null && gates.has(id)
    );
    if (kills === null || needed.some((id) => gates.get(id) === null)) {
      out.set(systemId, null);
      continue;
    }
    const systemGates = needed.flatMap((id) => {
      const gate = gates.get(id);
      if (!gate || gate.system_id !== systemId) return [];
      const destinationId = gate.destination.system_id;
      const destinationName = nameOf(destinationId) ?? gate.name;
      return [{ destinationId, destinationName, position: gate.position }];
    });
    out.set(systemId, { kills, gates: systemGates });
  }
  return out;
}

const distance = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function gateKills(
  kills: readonly { time: number; position?: Vec3 }[],
  gates: readonly Stargate[],
  now: number
): GateKills[] {
  const byGate = new Map<Stargate, GateKills>();
  for (const { time, position } of kills) {
    if (!position || now - time > GATE_KILL_WINDOW_MS) continue;
    let nearest: Stargate | null = null;
    let best = GATE_KILL_RANGE_M;
    for (const gate of gates) {
      const d = distance(position, gate.position);
      if (d <= best) [nearest, best] = [gate, d];
    }
    if (!nearest) continue;
    const ageMs = Math.max(0, now - time);
    const tally = byGate.get(nearest);
    if (tally) {
      tally.kills += 1;
      tally.newestAgeMs = Math.min(tally.newestAgeMs, ageMs);
    } else {
      const { destinationId, destinationName } = nearest;
      byGate.set(nearest, { destinationId, destinationName, kills: 1, newestAgeMs: ageMs });
    }
  }
  return [...byGate.values()].sort((a, b) => b.kills - a.kills || a.newestAgeMs - b.newestAgeMs);
}

export function gateExits(
  rows: readonly { systemId: number; entry: { kind: string } | null }[]
): Map<number, Set<number>> {
  const exits = new Map<number, Set<number>>();
  for (let i = 1; i < rows.length; i++) {
    if (rows[i].entry?.kind !== 'gate') continue;
    const from = rows[i - 1].systemId;
    const to = exits.get(from) ?? new Set<number>();
    to.add(rows[i].systemId);
    exits.set(from, to);
  }
  return exits;
}
