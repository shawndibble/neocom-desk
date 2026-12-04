import { mix } from '../../../sandbox/gen';
import { ARDEN, MIRA, TOBIN } from '../../world/cast';
import { utcDay } from '../../../../../src/engine/localDay';
import { buildBooks } from './books';
import {
  CAST_IDS,
  DAY,
  GAP_DAYS,
  HOUR,
  JOURNAL_DAYS,
  MINUTE,
  NOW,
  SNAPSHOT_DAYS,
  TUESDAY,
  dayKey,
  dayStartMs,
} from './data';
import {
  CONTRACT,
  DRAKE_FIT,
  assetLocationValues,
  assetTotal,
  hubPrice,
  orderLayers,
} from './holdings';
import { TT } from './data';

export interface SnapshotRow {
  id: string;
  characterId: number;
  day: string;
  wallet: number;
  assetValue: number;
  escrow: number;
  sellStock: number;
  contractStock: number;
  hubId: string;
  updatedAt: number;
}
export interface LocationRow {
  id: string;
  characterId: number;
  day: string;
  recordedAt: number;
  locations: { id: number; kind: 'station'; value: number }[];
}

export const TUNING = { ardenAssetGrowthPerDay: 0.5e6, otherAssetGrowthPerDay: 0.05e6 };

export const DRAKE_PACKAGE_VALUE = Math.round(
  hubPrice(TT.drake) + DRAKE_FIT.reduce((sum, [typeId]) => sum + hubPrice(typeId), 0)
);

const snapshotTime = (daysAgo: number): number =>
  daysAgo === 0 ? NOW - 90_000 : dayStartMs(daysAgo) + 20 * HOUR + 30 * MINUTE;

function walletAt(characterId: number, at: number, daysAgo: number): number {
  const { journal } = buildBooks(characterId);
  const ordered = [...journal].reverse();
  const first = ordered[0]!;
  if (daysAgo >= JOURNAL_DAYS) {
    const start = first.balance - first.amount;
    return Math.round(start + ((mix(daysAgo * 7 + characterId) - 500) / 500) * 900_000);
  }
  let balance = first.balance - first.amount;
  for (const row of ordered) {
    if (Date.parse(row.date) > at) break;
    balance = row.balance;
  }
  return balance;
}

export function snapshotRows(): { snapshots: SnapshotRow[]; locations: LocationRow[] } {
  const snapshots: SnapshotRow[] = [];
  const locations: LocationRow[] = [];
  for (const characterId of CAST_IDS) {
    const orders = orderLayers(characterId);
    const assetsNow = assetTotal(characterId);
    const growth =
      characterId === ARDEN.id ? TUNING.ardenAssetGrowthPerDay : TUNING.otherAssetGrowthPerDay;
    for (let d = 0; d < SNAPSHOT_DAYS; d += 1) {
      if ((GAP_DAYS as readonly number[]).includes(d)) continue;
      const at = snapshotTime(d);
      const wobble = ((mix(d * 13 + characterId) - 500) / 500) * 0.012;
      let assetValue = assetsNow - growth * d;
      if (characterId === ARDEN.id && d === TUESDAY) assetValue -= DRAKE_PACKAGE_VALUE;
      assetValue = Math.round(assetValue * (1 + wobble));
      const sellFactor = 0.8 + ((mix(d * 5 + characterId * 3) % 100) / 100) * 0.2;
      const sellStock = Math.round(orders.sellStock * (d === 0 ? 1 : sellFactor));
      const escrow = Math.round(
        orders.escrow * (d === 0 ? 1 : 0.7 + ((mix(d * 3) % 100) / 100) * 0.3)
      );
      const contractStock =
        characterId === ARDEN.id && d <= CONTRACT.startedDaysAgo ? CONTRACT.value : 0;
      snapshots.push({
        id: `${characterId}:${dayKey(d)}`,
        characterId,
        day: dayKey(d),
        wallet: Math.round(walletAt(characterId, at, d) * 100) / 100,
        assetValue,
        escrow,
        sellStock,
        contractStock,
        hubId: 'amarr',
        updatedAt: d === 0 ? at : at + (mix(d) % 40) * MINUTE,
      });
    }
    const today = snapshots.find(
      (row) => row.characterId === characterId && row.day === dayKey(0)
    )!;
    const parts = assetLocationValues(characterId);
    const sum = parts.reduce((acc, part) => acc + part.value, 0);
    today.assetValue = sum;
    locations.push({
      id: today.id,
      characterId,
      day: today.day,
      recordedAt: today.updatedAt,
      locations: parts,
    });
  }
  return { snapshots, locations };
}

export function summarise(): Record<string, unknown> {
  const { snapshots } = snapshotRows();
  const total = (day: string) =>
    snapshots
      .filter((row) => row.day === day)
      .reduce(
        (sum, row) =>
          sum + row.wallet + row.assetValue + row.escrow + row.sellStock + row.contractStock,
        0
      );
  const walletTotal = (day: string) =>
    snapshots.filter((row) => row.day === day).reduce((sum, row) => sum + row.wallet, 0);
  const out: Record<string, unknown> = {};
  for (const d of [89, 60, 30, 29, 10, 7, 6, 5, 4, 3, 1, 0]) {
    out[`d${d}`] = { nw: Math.round(total(dayKey(d))), wallet: Math.round(walletTotal(dayKey(d))) };
  }
  out.snapshotsToday = snapshots.filter((row) => row.day === dayKey(0)).map((row) => ({ ...row }));
  return out;
}

export const NOW_DAY = utcDay(NOW);
export const ONE_DAY = DAY;
export const MIRA_ID = MIRA.id;
export const TOBIN_ID = TOBIN.id;
