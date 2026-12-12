export const MAX_POINT_LIGHTS = 16;
export const POINT_KNEE = 0.55;
export const POINT_PEAK = 0.8;
const LIGHT_FLOATS = 7;

export interface PackedPointLights {
  count: number;
  spots: Float32Array;
  hues: Float32Array;
}

export function packPointLights(entry: unknown): PackedPointLights {
  const spots = new Float32Array(MAX_POINT_LIGHTS * 4);
  const hues = new Float32Array(MAX_POINT_LIGHTS * 3);
  if (!Array.isArray(entry) || entry.length % LIGHT_FLOATS !== 0) return { count: 0, spots, hues };
  let count = 0;
  for (let at = 0; at < entry.length && count < MAX_POINT_LIGHTS; at += LIGHT_FLOATS) {
    const light: unknown[] = entry.slice(at, at + LIGHT_FLOATS);
    if (!light.every((value): value is number => typeof value === 'number' && isFinite(value)))
      continue;
    const [, , , radius = 0, ...hue] = light;
    if (radius <= 0 || hue.some((value) => value < 0) || hue.every((value) => value === 0))
      continue;
    spots.set(light.slice(0, 4), count * 4);
    hues.set(hue, count * 3);
    count += 1;
  }
  return { count, spots, hues };
}

export function cappedLight(shed: readonly number[]): number[] {
  const most = Math.max(...shed);
  if (most <= POINT_KNEE) return [...shed];
  const room = POINT_PEAK - POINT_KNEE;
  const scale = (POINT_KNEE + room * (1 - Math.exp((POINT_KNEE - most) / room))) / most;
  return shed.map((value) => value * scale);
}
