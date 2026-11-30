/** V7: the two Survey Scanner pastes. Scan 2 is 20 minutes of mining later: 78,6xx m3 of 1,340,000 gone, so the finish is 5h 20.9m after scan 2. */
import { ORE } from './V7-data';

const ROCKS: { ore: string; v1: number; km: number }[] = [
  { ore: 'Euxenite', v1: 220_000, km: 12 },
  { ore: 'Euxenite', v1: 180_000, km: 18 },
  { ore: 'Cobaltite', v1: 260_000, km: 9 },
  { ore: 'Cobaltite', v1: 140_000, km: 24 },
  { ore: 'Titanite', v1: 300_000, km: 15 },
  { ore: 'Scheelite', v1: 240_000, km: 31 },
];
export const MINED_SHARE = 0.058807;
const PRICE: Record<string, number> = { Euxenite: 1450, Cobaltite: 980, Titanite: 760, Scheelite: 620 };
const n = (x: number) => x.toLocaleString('en-US');

export const rockVolume = (v1: number, which: 1 | 2): number => (which === 1 ? v1 : Math.round((v1 * (1 - MINED_SHARE)) / 10) * 10);

export function scanText(which: 1 | 2): string {
  return ROCKS.map((r) => {
    const volume = rockVolume(r.v1, which);
    const units = volume / 10;
    return `${r.ore}\t${n(units)}\t${n(volume)} m3\t${n(units * PRICE[r.ore])}.00 ISK\t${r.km} km`;
  }).join('\n');
}

export function etaSecondsAfterScan2(): number {
  const first = ROCKS.reduce((a, r) => a + r.v1, 0);
  const second = ROCKS.reduce((a, r) => a + rockVolume(r.v1, 2), 0);
  return (second * 1200) / (first - second);
}
export { ORE };
