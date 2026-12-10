import { execFileSync } from 'node:child_process';
import { Readable } from 'node:stream';
import unbzip2Stream from 'unbzip2-stream';
import { describe, expect, it } from 'vitest';
import { OpenPriceFold, SNAPSHOT_HUBS, StationPriceFold } from './marketOpenPrices.js';
import { foldBz2Snapshot, foldOrdersCsv, parseIsBuy } from './marketOrdersArchive.js';

const HEADER =
  'duration,is_buy_order,issued,location_id,min_volume,order_id,price,range,system_id,type_id,volume_remain,volume_total,http_last_modified,station_id,region_id,constellation_id';
const row = (buy: boolean, price: number, type: number, region: number) =>
  `90,${buy},2026-09-18T15:01:18Z,60003760,1,1,${price},region,30000142,${type},5,5,2026-10-17T23:44:45Z,60003760,${region},20000020`;
const CSV = [
  HEADER,
  row(true, 5.5, 34, 10000002),
  row(true, 5.6, 34, 10000002),
  row(false, 6.1, 34, 10000002),
  row(false, 6.0, 34, 10000002),
  row(false, 7, 34, 10000001),
  '',
].join('\n');

describe('foldOrdersCsv', () => {
  it('folds a plain CSV stream by column name', async () => {
    const fold = new OpenPriceFold();
    const rows = await foldOrdersCsv(Readable.from([CSV]), fold);
    expect(rows).toBe(5);
    expect([...fold.entries()]).toEqual([{ regionId: 10000002, typeId: 34, buy: 5.6, sell: 6.0 }]);
  });

  it('feeds the station fold from the same pass, keyed on location_id', async () => {
    const elsewhere = row(true, 99, 34, 10000002).replace(
      '2026-09-18T15:01:18Z,60003760,',
      '2026-09-18T15:01:18Z,60003761,'
    );
    const fold = new OpenPriceFold();
    const stations = new StationPriceFold(SNAPSHOT_HUBS, [34]);
    const rows = await foldOrdersCsv(Readable.from([`${CSV}${elsewhere}\n`]), fold, stations);
    expect(rows).toBe(6);
    expect([...fold.entries()][0]).toMatchObject({ buy: 99, sell: 6.0 });
    expect(stations.prices(60003760)).toEqual({ 34: [5.6, 6.0] });
  });

  it("hands the station fold each order's remaining units", async () => {
    const stations = new StationPriceFold(SNAPSHOT_HUBS, [34]);
    await foldOrdersCsv(Readable.from([CSV]), new OpenPriceFold(), stations);
    expect([...stations.entries()]).toEqual([
      { stationId: 60003760, typeId: 34, buy: 5.6, sell: 6.0, stock: 10 },
    ]);
  });

  it('still folds the prices of a snapshot without volume_remain, with no stock', async () => {
    const csv = 'is_buy_order,price,type_id,region_id,location_id\nfalse,6,34,10000002,60003760\n';
    const stations = new StationPriceFold(SNAPSHOT_HUBS, [34]);
    await foldOrdersCsv(Readable.from([csv]), new OpenPriceFold(), stations);
    const [entry] = [...stations.entries()];
    expect(entry).toEqual({ stationId: 60003760, typeId: 34, buy: null, sell: 6 });
    expect('stock' in entry).toBe(false);
  });

  it('rejects a station fold when location_id is missing', async () => {
    const csv = 'is_buy_order,price,type_id,region_id\ntrue,1,34,10000002\n';
    await expect(
      foldOrdersCsv(
        Readable.from([csv]),
        new OpenPriceFold(),
        new StationPriceFold(SNAPSHOT_HUBS, [34])
      )
    ).rejects.toThrow(/location_id/);
    await expect(foldOrdersCsv(Readable.from([csv]), new OpenPriceFold())).resolves.toBe(1);
  });

  it('survives chunk boundaries inside a row', async () => {
    const fold = new OpenPriceFold();
    await foldOrdersCsv(Readable.from([CSV.slice(0, 300), CSV.slice(300)]), fold);
    expect(fold.size).toBe(1);
  });

  it('streams through bzip2 decompression', async () => {
    const bz2 = execFileSync('bzip2', ['-c'], { input: CSV });
    const fold = new OpenPriceFold();
    await foldOrdersCsv(Readable.from([bz2]).pipe(unbzip2Stream()), fold);
    expect([...fold.entries()][0]).toMatchObject({ buy: 5.6, sell: 6.0 });
  });

  it('rejects a snapshot without the needed columns', async () => {
    await expect(foldOrdersCsv(Readable.from(['a,b\n1,2\n']), new OpenPriceFold())).rejects.toThrow(
      /missing a column/
    );
  });

  it('rejects, rather than ending quietly, when the source errors mid-stream', async () => {
    const source = new Readable({ read() {} });
    source.push(CSV.slice(0, 400));
    const fold = new OpenPriceFold();
    const done = foldOrdersCsv(source, fold);
    setTimeout(() => source.destroy(new Error('connection reset')), 10);
    await expect(done).rejects.toThrow('connection reset');
  });

  it('rejects when the bzip2 stream is corrupt or truncated', async () => {
    const bz2 = execFileSync('bzip2', ['-c'], { input: CSV.repeat(200) });
    const cut = bz2.subarray(0, Math.floor(bz2.length / 2));
    await expect(
      foldOrdersCsv(Readable.from([cut]).pipe(unbzip2Stream()), new OpenPriceFold())
    ).rejects.toThrow();
  });

  it('fails the run on an unknown is_buy_order value', async () => {
    const bad = CSV.replace('90,true,', '90,yes,');
    await expect(foldOrdersCsv(Readable.from([bad]), new OpenPriceFold())).rejects.toThrow(
      /is_buy_order/
    );
  });
});

describe('foldBz2Snapshot', () => {
  it('decompresses and folds a compressed snapshot stream', async () => {
    const bz2 = execFileSync('bzip2', ['-c'], { input: CSV });
    const fold = new OpenPriceFold();
    expect(await foldBz2Snapshot(Readable.from([bz2]), fold)).toBe(5);
    expect([...fold.entries()][0]).toMatchObject({ buy: 5.6, sell: 6.0 });
  });

  it('rejects when the download is corrupt or truncated', async () => {
    const bz2 = execFileSync('bzip2', ['-c'], { input: CSV.repeat(200) });
    const cut = bz2.subarray(0, Math.floor(bz2.length / 2));
    await expect(foldBz2Snapshot(Readable.from([cut]), new OpenPriceFold())).rejects.toThrow();
  });

  it('keeps the decompressor under the default listener limit (no MaxListenersExceededWarning)', async () => {
    const warnings: string[] = [];
    const onWarning = (w: Error) => warnings.push(w.name);
    process.on('warning', onWarning);
    try {
      const bz2 = execFileSync('bzip2', ['-c'], { input: CSV });
      await foldBz2Snapshot(Readable.from([bz2]), new OpenPriceFold());
      await new Promise((resolve) => setImmediate(resolve));
    } finally {
      process.off('warning', onWarning);
    }
    expect(warnings).not.toContain('MaxListenersExceededWarning');
  });
});

describe('parseIsBuy', () => {
  it('accepts any casing of true and false and nothing else', () => {
    expect(['true', 'True', 'TRUE'].map(parseIsBuy)).toEqual([true, true, true]);
    expect(['false', 'False', 'FALSE'].map(parseIsBuy)).toEqual([false, false, false]);
    for (const v of ['', '1', '0', 'yes', undefined]) expect(() => parseIsBuy(v)).toThrow();
  });
});

describe('foldOrderBooksCsv', () => {
  it('folds station levels by column name and ignores other stations', async () => {
    const { HaulingBookFold } = await import('./haulingBooks.js');
    const elsewhere = row(false, 1, 34, 10000002).replace(
      '2026-09-18T15:01:18Z,60003760,',
      '2026-09-18T15:01:18Z,60003761,'
    );
    const books = new HaulingBookFold([60003760]);
    const { foldOrderBooksCsv } = await import('./marketOrdersArchive.js');
    const rows = await foldOrderBooksCsv(Readable.from([`${CSV}${elsewhere}\n`]), books);
    expect(rows).toBe(6);
    const [sell, buy] = books.toObject(60003760, { lastSyncedAt: 0, asOf: 0 }).types[34];
    expect(sell).toEqual([
      [6.0, 5, 1],
      [6.1, 5, 1],
      [7, 5, 1],
    ]);
    expect(buy).toEqual([
      [5.6, 5, 1],
      [5.5, 5, 1],
    ]);
  });

  it('throws when a column is missing', async () => {
    const { HaulingBookFold } = await import('./haulingBooks.js');
    const { foldOrderBooksCsv } = await import('./marketOrdersArchive.js');
    await expect(
      foldOrderBooksCsv(Readable.from(['price,type_id\n1,2\n']), new HaulingBookFold([1]))
    ).rejects.toThrow(/missing a column/);
  });

  it('also folds each hub order with its id, totals, issued time and duration', async () => {
    const { HaulingBookFold } = await import('./haulingBooks.js');
    const { HubOrderFold } = await import('./hubOrderActivity.js');
    const { foldOrderBooksCsv } = await import('./marketOrdersArchive.js');
    const csv = [
      HEADER,
      '90,false,2026-09-18T15:01:18Z,60003760,1,7478456673,128.1,region,30000142,18,58,60,2026-10-17T23:44:45Z,60003760,10000002,20000020',
      '30,true,2026-09-19T00:00:00Z,60008494,1,7478456674,11.49,station,30002187,19,4,5,2026-10-17T23:44:45Z,60008494,10000043,20000322',
      '',
    ].join('\n');
    const orders = new HubOrderFold([60003760]);
    await foldOrderBooksCsv(Readable.from([csv]), new HaulingBookFold([60003760]), orders);
    expect([...orders.orders(60003760).values()]).toEqual([
      {
        orderId: 7478456673,
        typeId: 18,
        isBuy: false,
        price: 128.1,
        remain: 58,
        total: 60,
        issuedMs: Date.parse('2026-09-18T15:01:18Z'),
        durationDays: 90,
      },
    ]);
  });

  it('still folds the books when the order columns are missing, and marks the orders unreadable', async () => {
    const { HaulingBookFold } = await import('./haulingBooks.js');
    const { HubOrderFold } = await import('./hubOrderActivity.js');
    const { foldOrderBooksCsv } = await import('./marketOrdersArchive.js');
    const csv = 'is_buy_order,price,type_id,location_id,volume_remain\nfalse,1,2,3,4\n';
    const books = new HaulingBookFold([3]);
    const orders = new HubOrderFold([3]);
    await foldOrderBooksCsv(Readable.from([csv]), books, orders);
    expect(books.typeCount(3)).toBe(1);
    expect(orders.unreadableColumns).toEqual(['order_id', 'volume_total', 'issued', 'duration']);
    expect(orders.orders(3).size).toBe(0);
  });
});
