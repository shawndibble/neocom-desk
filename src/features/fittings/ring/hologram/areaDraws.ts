import { sum } from '@/engine/math';

export interface TriangleSource {
  triangles: Uint32Array;
  parts: number[];
}

export interface AreaDraw {
  type: number;
  first: number;
  count: number;
}

function typesOf(runs: number[][] | null, parts: number[]): Uint8Array | null {
  if (runs?.length !== parts.length) return null;
  const types = new Uint8Array(sum(parts));
  let at = 0;
  for (const [part, run] of runs.entries()) {
    const end = at + parts[part]!;
    for (let i = 0; i < run.length; i += 2) {
      const next = at + run[i + 1]!;
      if (next > end) return null;
      types.fill(run[i]!, at, next);
      at = next;
    }
    if (at !== end) return null;
  }
  return types;
}

export function areaDraws(
  parts: number[],
  runs: number[][] | null,
  source?: TriangleSource
): AreaDraw[][] {
  const types = typesOf(runs, source?.parts ?? parts);
  let triangle = 0;
  return parts.map((count) => {
    const draws: AreaDraw[] = [];
    for (const end = triangle + count; triangle < end; triangle++) {
      const type = types?.[source ? source.triangles[triangle]! : triangle] ?? 0;
      const last = draws.at(-1);
      if (last?.type === type) last.count += 1;
      else draws.push({ type, first: triangle, count: 1 });
    }
    return draws;
  });
}
