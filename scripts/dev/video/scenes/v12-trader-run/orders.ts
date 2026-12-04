import { brokerFeePct, salesTaxPct } from '../../../../../src/engine/industry/fees';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '../../../../../src/lib/age';
import { groupQty } from '../../world/wallet';
import {
  AMARR,
  BUY_AT,
  DOMAIN,
  FORGE,
  ITEM_BY_ID,
  ITEMS,
  JITA,
  DODIXIE,
  SINQ,
  LIST_AT,
  iso,
  itemNamed,
  tick4,
  vnow,
  SYSTEMS,
  RHEA,
  RHEA_WALLET,
  V12_CLOCK,
  type Level,
  type TradeItem,
  type V12State,
} from './data';

export interface RegionOrder {
  order_id: number;
  type_id: number;
  location_id: number;
  system_id: number;
  is_buy_order: boolean;
  price: number;
  volume_total: number;
  volume_remain: number;
  min_volume: number;
  duration: number;
  range: string;
  issued: string;
}

export interface OwnOrder {
  order_id: number;
  type_id: number;
  region_id: number;
  location_id: number;
  is_buy_order: boolean;
  is_corporation: boolean;
  price: number;
  volume_total: number;
  volume_remain: number;
  min_volume: number;
  issued: string;
  duration: number;
  range: string;
}

type Role = 'A' | 'B' | 'C' | 'ok' | 'gone';
interface Plan {
  name: string;
  bought: number;
  sold: number;
  role: Role;
}

export const TRIP: Plan[] = [
  { name: 'Dark Blood Multifrequency M', bought: 84, sold: 84, role: 'gone' },
  { name: 'Imperial Navy Multifrequency M', bought: 333, sold: 333, role: 'gone' },
  { name: 'Dark Blood Xray M', bought: 61, sold: 61, role: 'gone' },
  { name: 'Imperial Navy Xray M', bought: 220, sold: 130, role: 'A' },
  { name: 'Imperial Navy Multifrequency S', bought: 482, sold: 391, role: 'ok' },
  { name: 'Imperial Navy Ultraviolet S', bought: 263, sold: 98, role: 'B' },
  { name: 'Blood Multifrequency S', bought: 105, sold: 44, role: 'ok' },
  { name: 'Imperial Navy Xray S', bought: 316, sold: 205, role: 'ok' },
  { name: 'Imperial Navy Gamma S', bought: 263, sold: 151, role: 'C' },
  { name: 'Imperial Navy Gamma M', bought: 70, sold: 31, role: 'ok' },
  { name: 'Imperial Navy Ultraviolet M', bought: 30, sold: 12, role: 'ok' },
  { name: 'Imperial Navy Multifrequency L', bought: 4, sold: 4, role: 'gone' },
  { name: 'Imperial Navy Capacitor Power Relay', bought: 5, sold: 5, role: 'gone' },
];
export const PLAN_BY_ID = new Map(TRIP.map((plan) => [itemNamed(plan.name).id, plan]));

export const RIVAL_B_PRICE = 134_200;
export const MY_B_PRICE = 136_200;
export const DODIXIE_BID_B = 148_500;
const stateOfClock = (): V12State => V12_CLOCK.state;

export const myPrice = (item: TradeItem): number => tick4(item.jita[0]!.price * 0.999);
const livePrice = (item: TradeItem, state: V12State): number =>
  state === 'morning' && PLAN_BY_ID.get(item.id)?.role === 'B' ? MY_B_PRICE : myPrice(item);
const ORDER_ID = (index: number) => 6_400_000_001 + index;
const orderIdOf = (typeId: number) =>
  ORDER_ID(TRIP.findIndex((p) => itemNamed(p.name).id === typeId));

function walk(item: TradeItem, quantity: number): { price: number; units: number }[] {
  const out: { price: number; units: number }[] = [];
  let left = quantity;
  for (const level of item.amarr) {
    if (left <= 0) break;
    const take = Math.min(left, level.units);
    out.push({ price: level.price, units: take });
    left -= take;
  }
  return out;
}

export function sellPrice(item: TradeItem, plan: Plan): number {
  void plan;
  return myPrice(item);
}

const mixn = (n: number) => ((n * 2654435761) >>> 0) % 1000;

interface Fill {
  at: number;
  typeId: number;
  buy: boolean;
  price: number;
  units: number;
  location: number;
}

function fills(): Fill[] {
  const out: Fill[] = [];
  TRIP.forEach((plan, index) => {
    const item = itemNamed(plan.name);
    let t = BUY_AT + index * 7_000;
    for (const lot of walk(item, plan.bought)) {
      out.push({
        at: t,
        typeId: item.id,
        buy: true,
        price: lot.price,
        units: lot.units,
        location: AMARR,
      });
      t += 2_500;
    }
    const chunks = Math.min(plan.sold, 3 + (index % 4));
    let left = plan.sold;
    for (let c = 0; c < chunks; c += 1) {
      const units =
        c === chunks - 1
          ? left
          : Math.max(
              1,
              Math.floor((plan.sold / chunks) * (0.7 + (mixn(index * 11 + c) / 1000) * 0.6))
            );
      const take = Math.min(left, units);
      left -= take;
      const when =
        LIST_AT +
        50 * MINUTE_MS +
        ((c + 1) / chunks) * 10 * HOUR_MS -
        mixn(index * 5 + c) * 20_000 +
        index * 41_000;
      out.push({
        at: when,
        typeId: item.id,
        buy: false,
        price: sellPrice(item, plan),
        units: take,
        location: JITA,
      });
    }
  });
  return out.sort((a, b) => a.at - b.at);
}

const ACCOUNTING = 5;
const BROKER = 5;
const TAX = salesTaxPct(ACCOUNTING) / 100;
const BROKER_PCT = brokerFeePct(BROKER) / 100;
const round2 = (n: number) => Math.round(n * 100) / 100;

interface Raw {
  at: number;
  ref: string;
  amount: number;
  first: number;
  second: number;
  description: string;
  tx?: { type: number; price: number; qty: number; buy: boolean; loc: number };
}

function raws(state: V12State): Raw[] {
  if (state === 'haul') return [];
  const out: Raw[] = [];
  for (const f of fills()) {
    if (f.at > vnow() + 60 * MINUTE_MS && state === 'evening') continue;
    if (state === 'evening' && !f.buy) continue;
    const client = 91_000_100 + (mixn(f.typeId + f.at) % 40);
    const total = round2(f.price * f.units);
    const name = ITEM_BY_ID.get(f.typeId)!.name;
    out.push({
      at: f.at,
      ref: 'market_transaction',
      amount: f.buy ? -total : total,
      first: f.buy ? RHEA.id : client,
      second: f.buy ? client : RHEA.id,
      description: `Market: ${groupQty(f.units)} x ${name} ${f.buy ? 'bought' : 'sold'}`,
      tx: { type: f.typeId, price: f.price, qty: f.units, buy: f.buy, loc: f.location },
    });
    if (!f.buy)
      out.push({
        at: f.at + 1_000,
        ref: 'transaction_tax',
        amount: -round2(total * TAX),
        first: RHEA.id,
        second: 1_000_132,
        description: `Transaction tax for ${name}`,
      });
  }
  TRIP.forEach((plan, index) => {
    const item = itemNamed(plan.name);
    const value = plan.bought * myPrice(item);
    out.push({
      at: LIST_AT + index * 9_000,
      ref: 'brokers_fee',
      amount: -Math.max(100, round2(value * BROKER_PCT)),
      first: RHEA.id,
      second: 1_000_035,
      description: `Broker fee for order of ${item.name}`,
    });
  });
  return out.sort((a, b) => a.at - b.at);
}

export function walletRows(state: V12State) {
  const list = raws(state);
  const balance =
    state === 'morning'
      ? RHEA_WALLET
      : state === 'evening'
        ? RHEA_WALLET -
          raws('morning')
            .filter((r) => r.tx && !r.tx.buy)
            .reduce((s, r) => s + r.amount, 0) -
          raws('morning')
            .filter((r) => r.ref === 'transaction_tax')
            .reduce((s, r) => s + r.amount, 0)
        : RHEA_WALLET;
  const balances = new Array<number>(list.length);
  let running = balance;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    balances[i] = round2(running);
    running -= list[i]!.amount;
  }
  const base = 7_100_000_000;
  const txBase = 6_900_000_000;
  const journal: unknown[] = [];
  const transactions: unknown[] = [];
  list.forEach((raw, index) => {
    const id = base + index;
    journal.push({
      id,
      date: iso(raw.at),
      ref_type: raw.ref,
      amount: raw.amount,
      balance: balances[index],
      first_party_id: raw.first,
      second_party_id: raw.second,
      description: raw.description,
      ...(raw.ref === 'transaction_tax'
        ? { context_id: txBase + index - 1, context_id_type: 'market_transaction_id' }
        : {}),
      ...(raw.tx ? { context_id: txBase + index, context_id_type: 'market_transaction_id' } : {}),
    });
    if (raw.tx) {
      transactions.push({
        transaction_id: txBase + index,
        date: iso(raw.at),
        location_id: raw.tx.loc,
        type_id: raw.tx.type,
        unit_price: raw.tx.price,
        quantity: raw.tx.qty,
        client_id: raw.first === RHEA.id ? raw.second : raw.first,
        is_buy: raw.tx.buy,
        is_personal: true,
        journal_ref_id: id,
      });
    }
  });
  return { balance, journal: journal.reverse(), transactions: transactions.reverse() };
}

export function remainOf(plan: Plan, state: V12State): number {
  return state === 'evening' ? plan.bought : plan.bought - plan.sold;
}

export function rheaOpenOrders(): OwnOrder[] {
  const state = stateOfClock();
  if (state === 'haul') return [];
  return TRIP.flatMap((plan, index) => {
    const remain = remainOf(plan, state);
    if (remain <= 0) return [];
    const item = itemNamed(plan.name);
    return [
      {
        order_id: ORDER_ID(index),
        type_id: item.id,
        region_id: FORGE,
        location_id: JITA,
        is_buy_order: false,
        is_corporation: false,
        price: livePrice(item, state),
        volume_total: plan.bought,
        volume_remain: remain,
        min_volume: 1,
        issued: iso(LIST_AT + index * 9_000),
        duration: 90,
        range: 'region',
      },
    ];
  });
}
export const orderHistoryRows = (): unknown[] => [];

function levelOrders(
  levels: Level[],
  buy: boolean,
  typeId: number,
  station: number,
  system: number,
  seed: number,
  ageMin = 180
): RegionOrder[] {
  const out: RegionOrder[] = [];
  levels.forEach((level, li) => {
    if (level.units <= 0) return;
    const count = Math.max(1, level.orders);
    for (let k = 0; k < count; k += 1) {
      const units = Math.max(
        1,
        Math.floor(level.units / count) + (k === 0 ? level.units % count : 0)
      );
      out.push({
        order_id: 8_000_000_000 + seed * 1000 + li * 10 + k + (buy ? 500 : 0),
        type_id: typeId,
        location_id: station,
        system_id: system,
        is_buy_order: buy,
        price: level.price,
        volume_total: units * 2,
        volume_remain: units,
        min_volume: 1,
        duration: 90,
        range: buy ? 'station' : 'region',
        issued: iso(vnow() - (ageMin + ((seed + li * 7 + k * 13) % 600)) * MINUTE_MS),
      });
    }
  });
  return out;
}

const SELLING_STATES: V12State[] = ['evening', 'morning'];

export function jitaOrders(item: TradeItem): RegionOrder[] {
  const state = stateOfClock();
  const plan = PLAN_BY_ID.get(item.id);
  const seed = (item.id % 9000) + 3;
  const base = levelOrders(item.jita, false, item.id, JITA, SYSTEMS.jita, seed);
  let sells = base;
  let buyLevels = item.jitaBuy;
  if (plan && SELLING_STATES.includes(state) && remainOf(plan, state) > 0) {
    const mineId = orderIdOf(item.id);
    const mine: RegionOrder = {
      order_id: mineId,
      type_id: item.id,
      location_id: JITA,
      system_id: SYSTEMS.jita,
      is_buy_order: false,
      price: livePrice(item, state),
      volume_total: plan.bought,
      volume_remain: remainOf(plan, state),
      min_volume: 1,
      duration: 90,
      range: 'region',
      issued: iso(LIST_AT),
    };
    if (state === 'morning' && plan.role === 'A') {
      const rival = tick4(myPrice(item) * 0.988);
      sells = [
        {
          ...mine,
          order_id: 7_300_000_001,
          price: rival,
          volume_total: 140,
          volume_remain: 66,
          issued: iso(vnow() - 95 * MINUTE_MS),
        },
        mine,
        ...base,
      ];
    } else if (state === 'morning' && plan.role === 'B') {
      const shifted = levelOrders(
        item.jita.map((l, i) => ({ ...l, price: tick4(RIVAL_B_PRICE * (1.018 + 0.006 * i)) })),
        false,
        item.id,
        JITA,
        SYSTEMS.jita,
        seed
      );
      const rival: RegionOrder = {
        ...mine,
        order_id: 7_300_000_002,
        price: RIVAL_B_PRICE,
        volume_total: 90,
        volume_remain: 41,
        issued: iso(vnow() - 3 * MINUTE_MS),
      };
      sells = [rival, ...shifted, mine];
      buyLevels = item.jitaBuy.map((l, i) => ({ ...l, price: tick4(128_000 * (1 - 0.008 * i)) }));
    } else {
      sells = [mine, ...base];
    }
  }
  return [...sells, ...levelOrders(buyLevels, true, item.id, JITA, SYSTEMS.jita, seed)];
}

export function jitaSellLevels(item: TradeItem): Level[] {
  return levelsOf(jitaOrders(item).filter((o) => !o.is_buy_order));
}
export function jitaBuyLevels(item: TradeItem): Level[] {
  return levelsOf(
    jitaOrders(item).filter((o) => o.is_buy_order),
    true
  );
}
function levelsOf(orders: RegionOrder[], buy = false): Level[] {
  const byPrice = new Map<number, Level>();
  for (const o of orders) {
    const level = byPrice.get(o.price) ?? { price: o.price, units: 0, orders: 0 };
    level.units += o.volume_remain;
    level.orders += 1;
    byPrice.set(o.price, level);
  }
  return [...byPrice.values()].sort((a, b) => (buy ? b.price - a.price : a.price - b.price));
}

export function dodixieBuyLevels(item: TradeItem): Level[] {
  const plan = PLAN_BY_ID.get(item.id);
  const top =
    plan?.role === 'B' && stateOfClock() === 'morning'
      ? DODIXIE_BID_B
      : tick4(item.jita[0]!.price * 0.93);
  return [0, 1, 2, 3].map((i) => ({
    price: tick4(top * (1 - 0.007 * i)),
    units: [260, 300, 420, 500][i]!,
    orders: 2,
  }));
}

const STATION_OF: Record<number, { station: number; system: number }> = {
  [FORGE]: { station: JITA, system: SYSTEMS.jita },
  [DOMAIN]: { station: AMARR, system: SYSTEMS.amarr },
  [SINQ]: { station: DODIXIE, system: SYSTEMS.dodixie },
};

export function regionOrdersFor(regionId: number, typeId: number): RegionOrder[] {
  const item = ITEM_BY_ID.get(typeId);
  const at = STATION_OF[regionId];
  if (!item || !at) return [];
  const seed = (typeId % 9000) + (regionId % 7);
  if (regionId === FORGE) return jitaOrders(item);
  if (regionId === DOMAIN) {
    return [
      ...levelOrders(item.amarr, false, typeId, AMARR, at.system, seed),
      ...levelOrders(
        [{ price: item.amarrBuyMax, units: 400, orders: 3 }],
        true,
        typeId,
        AMARR,
        at.system,
        seed
      ),
    ];
  }
  return [
    ...levelOrders(
      item.jita.map((l) => ({ ...l, price: Math.round(l.price * 1.03) })),
      false,
      typeId,
      DODIXIE,
      at.system,
      seed
    ),
    ...levelOrders(dodixieBuyLevels(item), true, typeId, DODIXIE, at.system, seed),
  ];
}

export { DAY_MS, ITEMS };

export const orderIdOfName = (name: string): number => orderIdOf(itemNamed(name).id);
