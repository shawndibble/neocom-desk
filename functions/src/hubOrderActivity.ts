import { isFiniteNumber, isId, isPlainRecord } from './guards.js';
import { DAY_MS, MINUTE_MS, utcDay } from './timeConstants.js';

export interface HubOrder {
  orderId: number;
  typeId: number;
  isBuy: boolean;
  price: number;
  remain: number;
  total: number;
  issuedMs: number;
  durationDays: number;
}

export interface SideActivity {
  fillUnits: number;
  fillIsk: number;
  fills: number;
  reprices: number;
  opened: number;
  expired: number;
  vanished: number;
  vanishedUnits: number;
}

export type TypeActivity = [sell: SideActivity, buy: SideActivity];

export type StoredSide = [
  fillUnits: number,
  fillIsk: number,
  fills: number,
  reprices: number,
  opened: number,
  expired: number,
  vanished: number,
  vanishedUnits: number,
];

export interface HubActivityDay {
  stationId: number;
  day: string;
  lastAsOf: number;
  pairs: number;
  spanMinutes: number;
  types: Record<number, [StoredSide, StoredSide]>;
}

function emptySide(): SideActivity {
  return {
    fillUnits: 0,
    fillIsk: 0,
    fills: 0,
    reprices: 0,
    opened: 0,
    expired: 0,
    vanished: 0,
    vanishedUnits: 0,
  };
}

function sideOf(activity: Map<number, TypeActivity>, typeId: number, isBuy: boolean): SideActivity {
  let entry = activity.get(typeId);
  if (!entry) {
    entry = [emptySide(), emptySide()];
    activity.set(typeId, entry);
  }
  return entry[isBuy ? 1 : 0];
}

function addFill(side: SideActivity, units: number, price: number): void {
  if (!(units > 0)) return;
  side.fillUnits += units;
  side.fillIsk += units * price;
  side.fills += 1;
}

export const SNAPSHOT_CRAWL_MS = 30 * MINUTE_MS;

function opensInInterval(
  prev: ReadonlyMap<number, HubOrder>,
  prevAsOf: number
): (order: HubOrder) => boolean {
  const freshSince = prevAsOf - SNAPSHOT_CRAWL_MS;
  let newestSettledIdInBook = 0;
  for (const o of prev.values()) {
    if (o.issuedMs <= freshSince && o.orderId > newestSettledIdInBook) {
      newestSettledIdInBook = o.orderId;
    }
  }
  return (order) => order.issuedMs > freshSince && order.orderId > newestSettledIdInBook;
}

export function diffHubOrders(
  prev: ReadonlyMap<number, HubOrder>,
  next: ReadonlyMap<number, HubOrder>,
  prevAsOf: number,
  nextAsOf: number
): Map<number, TypeActivity> {
  const activity = new Map<number, TypeActivity>();
  const opensFresh = opensInInterval(prev, prevAsOf);
  for (const now of next.values()) {
    const before = prev.get(now.orderId);
    if (!before) {
      const side = sideOf(activity, now.typeId, now.isBuy);
      side.opened += 1;
      if (opensFresh(now)) {
        addFill(side, now.total - now.remain, now.price);
      }
      continue;
    }
    const repriced = before.price !== now.price || before.issuedMs !== now.issuedMs;
    const filled = before.remain - now.remain;
    if (!repriced && !(filled > 0)) continue;
    const side = sideOf(activity, now.typeId, now.isBuy);
    if (repriced) side.reprices += 1;
    addFill(side, filled, before.price);
  }
  for (const before of prev.values()) {
    if (next.has(before.orderId)) continue;
    const side = sideOf(activity, before.typeId, before.isBuy);
    if (before.issuedMs + before.durationDays * DAY_MS <= nextAsOf) {
      side.expired += 1;
    } else {
      side.vanished += 1;
      side.vanishedUnits += before.remain;
    }
  }
  return activity;
}

function toStored(side: SideActivity): StoredSide {
  return [
    side.fillUnits,
    side.fillIsk,
    side.fills,
    side.reprices,
    side.opened,
    side.expired,
    side.vanished,
    side.vanishedUnits,
  ];
}

function addStored(into: StoredSide, side: SideActivity): StoredSide {
  const add = toStored(side);
  return into.map((value, i) => value + add[i]) as StoredSide;
}

export function addPairToDay(
  stored: HubActivityDay | null,
  stationId: number,
  diff: ReadonlyMap<number, TypeActivity>,
  prevAsOf: number,
  nextAsOf: number
): HubActivityDay {
  const day = utcDay(nextAsOf);
  const base: HubActivityDay =
    stored && stored.day === day && stored.stationId === stationId
      ? stored
      : { stationId, day, lastAsOf: 0, pairs: 0, spanMinutes: 0, types: {} };
  if (nextAsOf <= base.lastAsOf) return base;
  const types = { ...base.types };
  for (const [typeId, [sell, buy]] of diff) {
    const [storedSell, storedBuy] = types[typeId] ?? [toStored(emptySide()), toStored(emptySide())];
    types[typeId] = [addStored(storedSell, sell), addStored(storedBuy, buy)];
  }
  return {
    stationId,
    day,
    lastAsOf: nextAsOf,
    pairs: base.pairs + 1,
    spanMinutes: base.spanMinutes + Math.round((nextAsOf - prevAsOf) / MINUTE_MS),
    types,
  };
}

function isStoredSide(value: unknown): value is StoredSide {
  return Array.isArray(value) && value.length === 8 && value.every(isFiniteNumber);
}

function isStoredType(value: unknown): value is [StoredSide, StoredSide] {
  return Array.isArray(value) && value.length === 2 && value.every(isStoredSide);
}

export function parseHubActivityDay(raw: unknown): HubActivityDay | null {
  if (!isPlainRecord(raw)) return null;
  const { stationId, day, lastAsOf, pairs, spanMinutes, types } = raw;
  if (!isId(stationId) || typeof day !== 'string' || !isPlainRecord(types)) return null;
  if (!isFiniteNumber(lastAsOf) || !isFiniteNumber(pairs) || !isFiniteNumber(spanMinutes)) {
    return null;
  }
  if (!Object.values(types).every(isStoredType)) return null;
  return raw as unknown as HubActivityDay;
}

function isReadable(order: HubOrder): boolean {
  return (
    isId(order.orderId) &&
    isId(order.typeId) &&
    isFiniteNumber(order.price) &&
    isFiniteNumber(order.remain) &&
    isFiniteNumber(order.total) &&
    isFiniteNumber(order.issuedMs) &&
    isFiniteNumber(order.durationDays)
  );
}

export class HubOrderFold {
  private readonly stations = new Map<number, Map<number, HubOrder>>();
  unreadableColumns: readonly string[] | null = null;

  constructor(stationIds: readonly number[]) {
    for (const id of stationIds) this.stations.set(id, new Map());
  }

  markUnreadable(columns: readonly string[]): void {
    this.unreadableColumns = columns;
  }

  add(stationId: number, order: HubOrder): void {
    if (!isReadable(order)) return;
    this.stations.get(stationId)?.set(order.orderId, order);
  }

  orders(stationId: number): ReadonlyMap<number, HubOrder> {
    return this.stations.get(stationId) ?? new Map();
  }
}

export interface HubOrderState {
  stationId: number;
  asOf: number;
  ids: number[];
  types: number[];
  buy: number[];
  prices: number[];
  remains: number[];
  totals: number[];
  issued: number[];
  durations: number[];
}

const STATE_COLUMNS = [
  'ids',
  'types',
  'buy',
  'prices',
  'remains',
  'totals',
  'issued',
  'durations',
] as const;

export function encodeHubOrders(
  stationId: number,
  asOf: number,
  orders: ReadonlyMap<number, HubOrder>
): HubOrderState {
  const state: HubOrderState = {
    stationId,
    asOf,
    ids: [],
    types: [],
    buy: [],
    prices: [],
    remains: [],
    totals: [],
    issued: [],
    durations: [],
  };
  for (const o of orders.values()) {
    state.ids.push(o.orderId);
    state.types.push(o.typeId);
    state.buy.push(o.isBuy ? 1 : 0);
    state.prices.push(o.price);
    state.remains.push(o.remain);
    state.totals.push(o.total);
    state.issued.push(Math.round(o.issuedMs / 1000));
    state.durations.push(o.durationDays);
  }
  return state;
}

export function decodeHubOrders(
  raw: unknown
): { stationId: number; asOf: number; orders: Map<number, HubOrder> } | null {
  if (!isPlainRecord(raw) || !isId(raw.stationId) || !isFiniteNumber(raw.asOf)) return null;
  const columns = STATE_COLUMNS.map((name) => raw[name]);
  if (!columns.every((c): c is number[] => Array.isArray(c) && c.every(isFiniteNumber))) {
    return null;
  }
  const [ids, types, buy, prices, remains, totals, issued, durations] = columns;
  if (columns.some((c) => c.length !== ids.length)) return null;
  const orders = new Map<number, HubOrder>();
  for (let i = 0; i < ids.length; i += 1) {
    orders.set(ids[i], {
      orderId: ids[i],
      typeId: types[i],
      isBuy: buy[i] === 1,
      price: prices[i],
      remain: remains[i],
      total: totals[i],
      issuedMs: issued[i] * 1000,
      durationDays: durations[i],
    });
  }
  return { stationId: raw.stationId, asOf: raw.asOf, orders };
}
