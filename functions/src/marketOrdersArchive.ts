import { Readable, pipeline } from 'node:stream';
import { parse } from 'csv-parse';
import unbzip2Stream from 'unbzip2-stream';
import type { HaulingBookFold } from './haulingBooks.js';
import type { HubOrderFold } from './hubOrderActivity.js';
import type { OpenPriceFold, StationPriceFold } from './marketOpenPrices.js';

const REQUIRED_COLUMNS = ['is_buy_order', 'price', 'type_id', 'region_id'] as const;
const LOCATION_COLUMN = 'location_id';
const UNITS_COLUMN = 'volume_remain';

export function parseIsBuy(value: string | undefined): boolean {
  const v = value?.toLowerCase();
  if (v === 'true') return true;
  if (v === 'false') return false;
  throw new Error(`market-order snapshot has an unexpected is_buy_order value: ${String(value)}`);
}

function snapshotCsvParser() {
  return parse({ skip_empty_lines: true, relax_column_count: true });
}

export function foldOrdersCsv(
  csv: Readable,
  fold: OpenPriceFold,
  stations?: StationPriceFold
): Promise<number> {
  const rows = snapshotCsvParser();
  pipeline(csv, rows, () => {});
  return foldRows(rows, fold, stations);
}

export function foldBz2Snapshot(
  compressed: Readable,
  fold: OpenPriceFold,
  stations?: StationPriceFold
): Promise<number> {
  const rows = snapshotCsvParser();
  pipeline(compressed, unbzip2Stream(), rows, () => {});
  return foldRows(rows, fold, stations);
}

async function foldRows(
  rows: ReturnType<typeof snapshotCsvParser>,
  fold: OpenPriceFold,
  stations?: StationPriceFold
): Promise<number> {
  let columns: Record<(typeof REQUIRED_COLUMNS)[number], number> | null = null;
  let location = -1;
  let remain = -1;
  let count = 0;
  for await (const row of rows as AsyncIterable<string[]>) {
    if (!columns) {
      const index = (name: string) => row.indexOf(name);
      const found = REQUIRED_COLUMNS.map(index);
      if (found.some((i) => i < 0)) {
        rows.destroy();
        throw new Error(
          `market-order snapshot is missing a column of ${REQUIRED_COLUMNS.join(', ')}`
        );
      }
      if (stations) {
        location = row.indexOf(LOCATION_COLUMN);
        if (location < 0) {
          rows.destroy();
          throw new Error(`market-order snapshot is missing the ${LOCATION_COLUMN} column`);
        }
        remain = row.indexOf(UNITS_COLUMN);
      }
      columns = {
        is_buy_order: found[0],
        price: found[1],
        type_id: found[2],
        region_id: found[3],
      };
      continue;
    }
    count++;
    const typeId = Number(row[columns.type_id]);
    const isBuy = parseIsBuy(row[columns.is_buy_order]);
    const price = Number(row[columns.price]);
    fold.add(Number(row[columns.region_id]), typeId, isBuy, price);
    stations?.add(
      Number(row[location]),
      typeId,
      isBuy,
      price,
      remain < 0 ? undefined : Number(row[remain])
    );
  }
  return count;
}

export async function fetchJson(url: string, userAgent: string): Promise<unknown | null> {
  const response = await fetch(url, { headers: { 'User-Agent': userAgent } });
  if (!response.ok) return null;
  return response.json().catch(() => null);
}

export async function foldSnapshotUrl(
  url: string,
  fold: OpenPriceFold,
  userAgent: string,
  stations?: StationPriceFold
): Promise<number> {
  const response = await fetch(url, { headers: { 'User-Agent': userAgent } });
  if (!response.ok || !response.body) {
    throw new Error(`EVE Ref market-orders fetch failed: HTTP ${response.status}`);
  }
  return foldBz2Snapshot(
    Readable.fromWeb(response.body as import('node:stream/web').ReadableStream<Uint8Array>),
    fold,
    stations
  );
}

const BOOK_COLUMNS = ['is_buy_order', 'price', 'type_id', 'location_id', 'volume_remain'] as const;
const ORDER_COLUMNS = ['order_id', 'volume_total', 'issued', 'duration'] as const;

export async function foldOrderBooksCsv(
  csv: Readable,
  books: HaulingBookFold,
  orders?: HubOrderFold
): Promise<number> {
  const rows = snapshotCsvParser();
  pipeline(csv, rows, () => {});
  return foldBookRows(rows, books, orders);
}

async function foldBookRows(
  rows: ReturnType<typeof snapshotCsvParser>,
  books: HaulingBookFold,
  orders?: HubOrderFold
): Promise<number> {
  let at: number[] | null = null;
  let orderAt: number[] | null = null;
  let count = 0;
  for await (const row of rows as AsyncIterable<string[]>) {
    if (!at) {
      const found = BOOK_COLUMNS.map((name) => row.indexOf(name));
      if (found.some((i) => i < 0)) {
        rows.destroy();
        throw new Error(`market-order snapshot is missing a column of ${BOOK_COLUMNS.join(', ')}`);
      }
      at = found;
      const orderFound = ORDER_COLUMNS.map((name) => row.indexOf(name));
      if (orderFound.every((i) => i >= 0)) orderAt = orderFound;
      else orders?.markUnreadable(ORDER_COLUMNS.filter((_, i) => orderFound[i] < 0));
      continue;
    }
    count++;
    const stationId = Number(row[at[3]]);
    const typeId = Number(row[at[2]]);
    const isBuy = parseIsBuy(row[at[0]]);
    const price = Number(row[at[1]]);
    const remain = Number(row[at[4]]);
    books.add(stationId, typeId, isBuy, price, remain);
    if (!orders || !orderAt) continue;
    const [orderId, total, issued, duration] = orderAt;
    orders.add(stationId, {
      orderId: Number(row[orderId]),
      typeId,
      isBuy,
      price,
      remain,
      total: Number(row[total]),
      issuedMs: Date.parse(row[issued]),
      durationDays: Number(row[duration]),
    });
  }
  return count;
}

export async function foldOrderBooksUrl(
  url: string,
  books: HaulingBookFold,
  userAgent: string,
  orders?: HubOrderFold
): Promise<{ rows: number; publishedAt: number | null }> {
  const response = await fetch(url, { headers: { 'User-Agent': userAgent } });
  if (!response.ok || !response.body) {
    throw new Error(`EVE Ref market-orders fetch failed: HTTP ${response.status}`);
  }
  const modified = Date.parse(response.headers.get('last-modified') ?? '');
  const expectedBytes = Number(response.headers.get('content-length'));
  const compressed = Readable.fromWeb(
    response.body as import('node:stream/web').ReadableStream<Uint8Array>
  );
  let receivedBytes = 0;
  compressed.on('data', (chunk: Buffer) => {
    receivedBytes += chunk.length;
  });
  const rows = snapshotCsvParser();
  pipeline(compressed, unbzip2Stream(), rows, () => {});
  const count = await foldBookRows(rows, books, orders);
  if (expectedBytes > 0 && receivedBytes !== expectedBytes) {
    throw new Error(
      `EVE Ref market-orders download was cut short (${receivedBytes} of ${expectedBytes} bytes)`
    );
  }
  return { rows: count, publishedAt: Number.isFinite(modified) ? modified : null };
}
