export type HopKind = 'gate' | 'hole' | 'bridge' | 'jump';

export interface WaypointLeg {
  to: number;
  rows: readonly { systemId: number; entry: { kind: HopKind } | null }[] | null;
}

export interface WaypointCutOff {
  entrance: number;
  exit: number;
  kind: Exclude<HopKind, 'gate'>;
}

export interface WaypointSequence {
  waypoints: number[];
  cutOff: WaypointCutOff | null;
}

export function waypointSequence(
  legs: readonly WaypointLeg[],
  { everySystem = false }: { everySystem?: boolean } = {}
): WaypointSequence {
  const waypoints: number[] = [];
  const add = (system: number) => {
    if (waypoints[waypoints.length - 1] !== system) waypoints.push(system);
  };

  for (const leg of legs) {
    if (leg.rows === null) break;
    const { rows } = leg;
    for (let index = 1; index < rows.length; index += 1) {
      const entrance = rows[index - 1].systemId;
      const { systemId: exit, entry } = rows[index];
      if (entry !== null && entry.kind !== 'gate') {
        if (index > 1 || waypoints.length > 0) add(entrance);
        return { waypoints, cutOff: { entrance, exit, kind: entry.kind } };
      }
      if (everySystem && index < rows.length - 1) add(exit);
    }
    if (rows.length > 1 || (rows.length === 1 && rows[0].systemId !== leg.to)) add(leg.to);
  }
  return { waypoints, cutOff: null };
}

export function waypointParts(waypoints: readonly number[]): number[][] {
  const parts: number[][] = [];
  let part: number[] = [];
  for (const system of waypoints) {
    if (part.includes(system)) {
      parts.push(part);
      part = [];
    }
    part.push(system);
  }
  if (part.length > 0) parts.push(part);
  return parts;
}
