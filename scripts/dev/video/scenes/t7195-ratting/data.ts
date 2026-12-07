import { HOUR_MS, MINUTE_MS } from '../../../../../src/lib/age';

export const AT = Date.UTC(2026, 11, 7, 18, 0);
export const TICK_MS = 20 * MINUTE_MS;

export const SYSTEM = {
  efa: 30003892,
  tama: 30002813,
  kedama: 30045346,
  rancer: 30002718,
  huola: 30003067,
} as const;

interface SessionPlan {
  daysAgo: number;
  startHour: number;
  ticks: number;
  system: number;
  perTick: number;
  tax?: number;
  reasons: readonly string[];
}

const GURISTAS = '900101: 14, 900102: 3';
const SERPENTIS = '900102: 11, 900104: 4';
const ANGEL = '900103: 12, 900101: 2';
const SANSHA = '900104: 9, 900103: 5';

export const SESSIONS: readonly SessionPlan[] = [
  {
    daysAgo: 28,
    startHour: 19,
    ticks: 9,
    system: SYSTEM.kedama,
    perTick: 9_100_000,
    tax: 1_010_000,
    reasons: [SANSHA],
  },
  {
    daysAgo: 25,
    startHour: 18,
    ticks: 12,
    system: SYSTEM.kedama,
    perTick: 9_600_000,
    tax: 1_070_000,
    reasons: [SANSHA, ANGEL],
  },
  {
    daysAgo: 22,
    startHour: 20,
    ticks: 6,
    system: SYSTEM.rancer,
    perTick: 7_400_000,
    reasons: [SERPENTIS],
  },
  {
    daysAgo: 19,
    startHour: 17,
    ticks: 10,
    system: SYSTEM.tama,
    perTick: 11_200_000,
    reasons: [ANGEL, GURISTAS],
  },
  {
    daysAgo: 16,
    startHour: 19,
    ticks: 8,
    system: SYSTEM.tama,
    perTick: 10_700_000,
    reasons: [GURISTAS],
  },
  {
    daysAgo: 13,
    startHour: 21,
    ticks: 3,
    system: SYSTEM.huola,
    perTick: 12_900_000,
    reasons: [GURISTAS],
  },
  {
    daysAgo: 11,
    startHour: 18,
    ticks: 11,
    system: SYSTEM.efa,
    perTick: 13_800_000,
    reasons: [GURISTAS, SERPENTIS],
  },
  {
    daysAgo: 9,
    startHour: 19,
    ticks: 7,
    system: SYSTEM.tama,
    perTick: 11_000_000,
    reasons: [ANGEL],
  },
  {
    daysAgo: 7,
    startHour: 17,
    ticks: 13,
    system: SYSTEM.efa,
    perTick: 14_400_000,
    reasons: [GURISTAS],
  },
  {
    daysAgo: 5,
    startHour: 20,
    ticks: 9,
    system: SYSTEM.efa,
    perTick: 13_200_000,
    reasons: [GURISTAS, ANGEL],
  },
  {
    daysAgo: 3,
    startHour: 18,
    ticks: 10,
    system: SYSTEM.efa,
    perTick: 14_100_000,
    reasons: [GURISTAS],
  },
  {
    daysAgo: 2,
    startHour: 17,
    ticks: 6,
    system: SYSTEM.kedama,
    perTick: 9_900_000,
    tax: 1_100_000,
    reasons: [SANSHA],
  },
  {
    daysAgo: 1,
    startHour: 19,
    ticks: 8,
    system: SYSTEM.efa,
    perTick: 14_800_000,
    reasons: [GURISTAS, SERPENTIS],
  },
];

export interface RattingRow {
  id: number;
  date: string;
  ref_type: string;
  description: string;
  amount: number;
  tax?: number;
  context_id?: number;
  context_id_type?: string;
  reason?: string;
  first_party_id: number;
  second_party_id: number;
}

const BASE_ID = 9_100_000_000;
const CONCORD = 1_000_125;

export function rattingRows(characterId: number, plans: readonly SessionPlan[] = SESSIONS) {
  const rows: RattingRow[] = [];
  const dayStart = Math.floor(AT / (24 * HOUR_MS)) * 24 * HOUR_MS;
  plans.forEach((plan, s) => {
    const start = dayStart - plan.daysAgo * 24 * HOUR_MS + plan.startHour * HOUR_MS;
    for (let i = 0; i < plan.ticks; i += 1) {
      const wobble = 0.85 + (((i * 7 + s * 3) % 9) / 9) * 0.3;
      const gross = Math.round((plan.perTick * wobble) / 1000) * 1000;
      const tax = plan.tax === undefined ? 0 : Math.round(gross * 0.1);
      rows.push({
        id: BASE_ID + s * 100 + i,
        date: new Date(start + i * TICK_MS).toISOString(),
        ref_type: 'bounty_prizes',
        description: 'Bounty prizes',
        amount: gross - tax,
        tax,
        context_id: plan.system,
        context_id_type: 'system_id',
        reason: plan.reasons[i % plan.reasons.length],
        first_party_id: CONCORD,
        second_party_id: characterId,
      });
    }
  });
  const ess = [
    { daysAgo: 6, amount: 31_500_000 },
    { daysAgo: 1, amount: 24_800_000 },
  ];
  ess.forEach(({ daysAgo, amount }, i) =>
    rows.push({
      id: BASE_ID + 90_000 + i,
      date: new Date(dayStart - daysAgo * 24 * HOUR_MS + 22 * HOUR_MS).toISOString(),
      ref_type: 'ess_escrow_transfer',
      description: 'ESS escrow payout',
      amount,
      first_party_id: CONCORD,
      second_party_id: characterId,
    })
  );
  return rows;
}
