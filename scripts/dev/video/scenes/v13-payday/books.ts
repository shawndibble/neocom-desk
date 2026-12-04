import { mix } from '../../../sandbox/gen';
import { ARDEN, MIRA, TOBIN } from '../../world/cast';
import { fairPrice } from '../../world/market';
import {
  AGENT,
  AMARR,
  EMPEROR_ID,
  ARDEN_SHIPS,
  CONCORD_ID,
  CORP_ID,
  DAY,
  HOUR,
  JOURNAL_DAYS,
  KHANID_PRIME,
  MINUTE,
  NOW,
  NPC_SHIP_TYPES,
  SCC_ID,
  TT,
  TUESDAY,
  WALLET_NOW,
  dayStartMs,
  nameOfType,
} from './data';
import { T } from '../../world/catalog';

export interface JournalRow {
  id: number;
  date: string;
  ref_type: string;
  amount: number;
  balance: number;
  first_party_id: number;
  second_party_id: number;
  description: string;
  reason?: string;
  tax?: number;
  tax_receiver_id?: number;
  context_id?: number;
  context_id_type?: string;
}
export interface TransactionRow {
  transaction_id: number;
  date: string;
  location_id: number;
  type_id: number;
  unit_price: number;
  quantity: number;
  client_id: number;
  is_buy: boolean;
  is_personal: boolean;
  journal_ref_id: number;
}

interface Raw {
  at: number;
  ref_type: string;
  amount: number;
  first: number;
  second: number;
  description: string;
  reason?: string;
  tx?: Omit<TransactionRow, 'transaction_id' | 'journal_ref_id' | 'date'>;
}

export const TAX_RATE = 0.05;
const SALES_TAX = 0.0337;
const BROKER_FEE = 0.0215;
const roundIsk = (n: number) => Math.round(n * 100) / 100;
const groupQty = (qty: number): string => String(qty).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const pilot = (n: number) => 91_000_000 + (n % 10);
const pick = (seed: number, lo: number, hi: number) => lo + (mix(seed) / 1000) * (hi - lo);

export const INSURANCE_PAYOUT = 19_185_000;
export const INSURANCE_PREMIUM = 2_460_000;
export const LOSS_AT = dayStartMs(TUESDAY) + 18 * HOUR + 52 * MINUTE + 14_000;
export const PAYOUT_AT = LOSS_AT + 11 * MINUTE + 37_000;
export const BUYS_AT = LOSS_AT + 63 * MINUTE;

export const DRAKE_FIT_BUYS: [number, number][] = [
  [TT.hml2, 6],
  [TT.bcs2, 3],
  [TT.lse2, 2],
  [TT.mshII, 2],
  [TT.dcu2, 1],
  [TT.mcdfe2, 3],
  [TT.scourgeFuryHM, 2400],
];

const LOOT: [number, [number, number]][] = [
  [T.damagedAnn, [20, 60]],
  [T.smashedTriggerUnit, [15, 45]],
  [T.friedInterfaceCircuit, [6, 20]],
  [T.wardConsole, [12, 34]],
  [T.lorentzFluid, [20, 60]],
  [T.alloyedTritaniumBar, [80, 240]],
  [T.contaminatedNanite, [30, 90]],
  [T.meltedCapacitorConsole, [40, 120]],
];

function agentFor(seed: number) {
  return mix(seed) % 5 === 0 ? AGENT.katitera : AGENT.ahtamaa;
}

function bountyReason(seed: number, kills: number): string {
  const parts = [
    [NPC_SHIP_TYPES[0].id, Math.round(kills * 0.5)],
    [NPC_SHIP_TYPES[1].id, Math.round(kills * 0.3)],
    [NPC_SHIP_TYPES[2].id, kills - Math.round(kills * 0.5) - Math.round(kills * 0.3)],
  ] as const;
  void seed;
  return parts
    .filter(([, count]) => count > 0)
    .map(([id, count]) => `${id}: ${count}`)
    .join(', ');
}

function taxLine(at: number, base: number, what: string): Raw {
  return {
    at: at + 1_000,
    ref_type: 'corporate_reward_tax',
    amount: -roundIsk(base * TAX_RATE),
    first: ARDEN.id,
    second: CORP_ID,
    description: `Corporation tax on ${what}`,
  };
}

function ardenRaw(): Raw[] {
  const out: Raw[] = [];
  for (let d = JOURNAL_DAYS - 1; d >= 0; d -= 1) {
    const income = SCALE.income * (d >= 30 ? SCALE.before : 1);
    const seed = d * 17 + ARDEN.id;
    const start = dayStartMs(d) + (9 + (mix(seed) % 5)) * HOUR + (mix(seed + 2) % 40) * MINUTE;
    const tuesday = d === TUESDAY;
    const missions = 3 + (mix(seed + 1) % 3);
    let sessionEnd = start;
    for (let k = 0; k < missions; k += 1) {
      const at = start + (k + 1) * 52 * MINUTE + (mix(seed + 10 + k) % 12) * MINUTE;
      sessionEnd = Math.max(sessionEnd, at);
      if (tuesday && k >= 2) continue;
      const agent = agentFor(seed + k * 3);
      const reward = roundIsk((250_000 + (mix(seed + 20 + k) / 1000) * 50_000) * income);
      const bonus = roundIsk((190_000 + (mix(seed + 30 + k) / 1000) * 40_000) * income);
      out.push({
        at,
        ref_type: 'agent_mission_reward',
        amount: reward,
        first: agent.id,
        second: ARDEN.id,
        description: `Mission reward from ${agent.name}`,
      });
      out.push(taxLine(at, reward, 'mission reward'));
      out.push({
        at: at + 2_000,
        ref_type: 'agent_mission_time_bonus_reward',
        amount: bonus,
        first: agent.id,
        second: ARDEN.id,
        description: `Mission time bonus from ${agent.name}`,
      });
      out.push(taxLine(at + 2_000, bonus, 'mission time bonus'));
    }
    const slotCount = Math.floor((sessionEnd - start) / (20 * MINUTE));
    const firstSlot = Math.ceil(start / (20 * MINUTE)) * 20 * MINUTE;
    for (let j = 0; j < slotCount; j += 1) {
      const at = firstSlot + j * 20 * MINUTE + 10_000 + (mix(seed + 40 + j) % 40) * 1000;
      if (tuesday && at > LOSS_AT) continue;
      const forced = tuesday && j === 3;
      if (!forced && mix(seed + 100 + j) % 100 >= SCALE.tickChance) continue;
      const kills = forced ? 31 : 14 + (mix(seed + 50 + j) % 27);
      const amount = roundIsk((600_000 + (mix(seed + 60 + j) / 1000) * 700_000) * income);
      out.push({
        at,
        ref_type: 'bounty_prizes',
        amount,
        first: CONCORD_ID,
        second: ARDEN.id,
        description: 'Bounty prizes',
        reason: forced
          ? `${NPC_SHIP_TYPES[0].id}: 19, ${NPC_SHIP_TYPES[1].id}: 12`
          : bountyReason(seed + j, kills),
      });
      out.push(taxLine(at, amount, 'bounty prizes'));
    }
    if (!tuesday && mix(seed + 5) % 100 < 82) {
      out.push({
        at: sessionEnd + 25 * MINUTE,
        ref_type: 'daily_goal_payouts',
        amount: 475_000,
        first: CONCORD_ID,
        second: ARDEN.id,
        description: 'Daily goal reward',
        reason: '697679',
      });
    }
    if (tuesday) {
      out.push({
        at: dayStartMs(d) + 8 * HOUR + 41 * MINUTE,
        ref_type: 'insurance',
        amount: -INSURANCE_PREMIUM,
        first: ARDEN.id,
        second: SCC_ID,
        description: 'Insurance premium for Drake',
      });
      out.push({
        at: PAYOUT_AT,
        ref_type: 'insurance',
        amount: INSURANCE_PAYOUT,
        first: SCC_ID,
        second: ARDEN.id,
        description: 'Insurance payout for Drake',
      });
    }
    const sells = mix(seed + 7) % 100 < SCALE.lootDays ? 1 : 0;
    for (let k = 0; k < sells; k += 1) {
      const [typeId, [lo, hi]] = LOOT[mix(seed + 8 + k * 5) % LOOT.length]!;
      const qty = Math.round(lo + (mix(seed + 9 + k) / 1000) * (hi - lo));
      const price = roundIsk(
        fairPrice(AMARR.stationId, typeId) * (0.996 + (mix(seed + k) % 8) / 1000)
      );
      const total = roundIsk(price * qty);
      const at =
        dayStartMs(d) +
        (11 + k * 4 + (mix(seed + 12 + k) % 3)) * HOUR +
        (mix(seed + k * 2) % 50) * MINUTE;
      out.push({
        at,
        ref_type: 'market_transaction',
        amount: total,
        first: pilot(seed + k),
        second: ARDEN.id,
        description: `Market: ${groupQty(qty)} x ${nameOfType(typeId)} sold`,
        tx: {
          location_id: AMARR.stationId,
          type_id: typeId,
          unit_price: price,
          quantity: qty,
          client_id: pilot(seed + k),
          is_buy: false,
          is_personal: true,
        },
      });
      out.push({
        at: at + 1_000,
        ref_type: 'transaction_tax',
        amount: -roundIsk(total * SALES_TAX),
        first: ARDEN.id,
        second: SCC_ID,
        description: `Transaction tax for ${nameOfType(typeId)}`,
      });
      out.push({
        at: at - 16 * HOUR,
        ref_type: 'brokers_fee',
        amount: -roundIsk(total * BROKER_FEE),
        first: ARDEN.id,
        second: EMPEROR_ID,
        description: `Broker fee for order of ${nameOfType(typeId)}`,
      });
    }
    if (d % 2 === 1 || tuesday) {
      const qty = 900 + (mix(seed + 14) % 900);
      const price = roundIsk(fairPrice(KHANID_PRIME.stationId, TT.scourgeFuryHM) * 0.99);
      const at = start - 25 * MINUTE;
      out.push({
        at,
        ref_type: 'market_transaction',
        amount: -roundIsk(price * qty),
        first: ARDEN.id,
        second: pilot(seed + 3),
        description: `Market: ${groupQty(qty)} x ${nameOfType(TT.scourgeFuryHM)} bought`,
        tx: {
          location_id: KHANID_PRIME.stationId,
          type_id: TT.scourgeFuryHM,
          unit_price: price,
          quantity: qty,
          client_id: pilot(seed + 3),
          is_buy: true,
          is_personal: true,
        },
      });
    }
  }
  DRAKE_FIT_BUYS.forEach(([typeId, qty], index) => {
    const hull = index === 0;
    const at = BUYS_AT + index * 90_000;
    if (hull) {
      pushBuy(out, at - 180_000, TT.drake, 1);
    }
    pushBuy(out, at, typeId, qty);
  });
  out.push({
    at: dayStartMs(17) + 14 * HOUR + 20 * MINUTE,
    ref_type: 'player_donation',
    amount: -TRANSFER_AMOUNT,
    first: ARDEN.id,
    second: MIRA.id,
    description: "Arden Kessil deposited cash into Mira Voskane's account",
    reason: 'Skill books',
  });
  return out;
}

export const TRANSFER_AMOUNT = 32_000_000;

function pushBuy(out: Raw[], at: number, typeId: number, qty: number): void {
  const price = roundIsk(fairPrice(KHANID_PRIME.stationId, typeId) * 0.998);
  const total = roundIsk(price * qty);
  const seller = pilot(typeId + qty);
  out.push({
    at,
    ref_type: 'market_transaction',
    amount: -total,
    first: ARDEN.id,
    second: seller,
    description: `Market: ${groupQty(qty)} x ${nameOfType(typeId)} bought`,
    tx: {
      location_id: KHANID_PRIME.stationId,
      type_id: typeId,
      unit_price: price,
      quantity: qty,
      client_id: seller,
      is_buy: true,
      is_personal: true,
    },
  });
  out.push({
    at: at - 60_000,
    ref_type: 'brokers_fee',
    amount: -roundIsk(total * BROKER_FEE),
    first: ARDEN.id,
    second: EMPEROR_ID,
    description: `Broker fee for order of ${nameOfType(typeId)}`,
  });
}

function miraRaw(): Raw[] {
  const out: Raw[] = [];
  for (let d = JOURNAL_DAYS - 1; d >= 0; d -= 1) {
    const seed = d * 29 + MIRA.id;
    if (mix(seed) % 100 < 28) {
      const typeId = [T.largeShieldExtenderII, T.nanitePaste, T.inertialStabilizersII][
        mix(seed + 1) % 3
      ]!;
      const qty = 1 + (mix(seed + 2) % 4);
      const price = roundIsk(fairPrice(AMARR.stationId, typeId) * 0.998);
      const total = roundIsk(price * qty);
      const at = dayStartMs(d) + (13 + (mix(seed + 3) % 6)) * HOUR;
      out.push({
        at,
        ref_type: 'market_transaction',
        amount: total,
        first: pilot(seed),
        second: MIRA.id,
        description: `Market: ${groupQty(qty)} x ${nameOfType(typeId)} sold`,
        tx: {
          location_id: AMARR.stationId,
          type_id: typeId,
          unit_price: price,
          quantity: qty,
          client_id: pilot(seed),
          is_buy: false,
          is_personal: true,
        },
      });
      out.push({
        at: at + 1_000,
        ref_type: 'transaction_tax',
        amount: -roundIsk(total * SALES_TAX),
        first: MIRA.id,
        second: SCC_ID,
        description: `Transaction tax for ${nameOfType(typeId)}`,
      });
    }
  }
  const at = dayStartMs(17) + 14 * HOUR + 20 * MINUTE;
  out.push({
    at,
    ref_type: 'player_donation',
    amount: TRANSFER_AMOUNT,
    first: ARDEN.id,
    second: MIRA.id,
    description: "Arden Kessil deposited cash into Mira Voskane's account",
    reason: 'Skill books',
  });
  out.push({
    at: at + 38 * MINUTE,
    ref_type: 'skill_purchase',
    amount: -20_100_000,
    first: MIRA.id,
    second: SCC_ID,
    description: 'Skill purchased: Advanced Mass Production',
  });
  out.push({
    at: at + 41 * MINUTE,
    ref_type: 'skill_purchase',
    amount: -11_800_000,
    first: MIRA.id,
    second: SCC_ID,
    description: 'Skill purchased: Caldari Cruiser',
  });
  return out;
}

function tobinRaw(): Raw[] {
  const out: Raw[] = [];
  for (let d = JOURNAL_DAYS - 1; d >= 0; d -= 1) {
    const seed = d * 31 + TOBIN.id;
    if (d % 3 === 1) {
      out.push({
        at: dayStartMs(d) + (15 + (mix(seed) % 4)) * HOUR,
        ref_type: 'contract_reward',
        amount: roundIsk(pick(seed + 1, 1_100_000, 1_900_000)),
        first: 92_000_000 + (mix(seed) % 4),
        second: TOBIN.id,
        description: 'Courier contract reward',
      });
    }
    if (mix(seed + 4) % 100 < 14) {
      const qty = 18_000 + (mix(seed + 5) % 40_000);
      const price = roundIsk(fairPrice(AMARR.stationId, T.cScordite) * 0.997);
      const total = roundIsk(price * qty);
      const at = dayStartMs(d) + 16 * HOUR;
      out.push({
        at,
        ref_type: 'market_transaction',
        amount: total,
        first: pilot(seed + 2),
        second: TOBIN.id,
        description: `Market: ${groupQty(qty)} x ${nameOfType(T.cScordite)} sold`,
        tx: {
          location_id: AMARR.stationId,
          type_id: T.cScordite,
          unit_price: price,
          quantity: qty,
          client_id: pilot(seed + 2),
          is_buy: false,
          is_personal: true,
        },
      });
      out.push({
        at: at + 1_000,
        ref_type: 'transaction_tax',
        amount: -roundIsk(total * SALES_TAX),
        first: TOBIN.id,
        second: SCC_ID,
        description: `Transaction tax for ${nameOfType(T.cScordite)}`,
      });
    }
  }
  return out;
}

export const SCALE = { income: 1, before: 0.8, tickChance: 14, lootDays: 60 };

export interface Books {
  journal: JournalRow[];
  transactions: TransactionRow[];
}

const cache = new Map<number, Books>();

export function buildBooks(characterId: number): Books {
  const hit = cache.get(characterId);
  if (hit) return hit;
  const source =
    characterId === ARDEN.id ? ardenRaw() : characterId === MIRA.id ? miraRaw() : tobinRaw();
  const raws = source.filter((raw) => raw.at <= NOW - 20 * MINUTE).sort((a, b) => a.at - b.at);
  const balances = new Array<number>(raws.length);
  let running = WALLET_NOW[characterId]!;
  for (let i = raws.length - 1; i >= 0; i -= 1) {
    balances[i] = roundIsk(running);
    running -= raws[i]!.amount;
  }
  const base = 7_000_000_000 + (characterId % 100) * 100_000_000;
  const txBase = 8_000_000_000 + (characterId % 100) * 100_000_000;
  const journal: JournalRow[] = [];
  const transactions: TransactionRow[] = [];
  raws.forEach((raw, index) => {
    const id = base + index;
    const date = new Date(raw.at).toISOString().replace('.000Z', 'Z');
    journal.push({
      id,
      date,
      ref_type: raw.ref_type,
      amount: raw.amount,
      balance: balances[index]!,
      first_party_id: raw.first,
      second_party_id: raw.second,
      description: raw.description,
      ...(raw.reason ? { reason: raw.reason } : {}),
      ...(raw.tx ? { context_id: txBase + index, context_id_type: 'market_transaction_id' } : {}),
    });
    if (raw.tx)
      transactions.push({ transaction_id: txBase + index, date, journal_ref_id: id, ...raw.tx });
  });
  const result = { journal: journal.reverse(), transactions: transactions.reverse() };
  cache.set(characterId, result);
  return result;
}

export function resetBooks(): void {
  cache.clear();
}

export const SPARE_DRAKE_NOTE = ARDEN_SHIPS.amarrDrake.name;
export const ONE_DAY = DAY;
