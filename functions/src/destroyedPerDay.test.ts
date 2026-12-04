import { Readable } from 'node:stream';
import { pack } from 'tar-stream';
import { describe, expect, it } from 'vitest';
import { destroyedShardKey } from './destroyedKeys.js';
import {
  DESTROYED_WINDOW_DAYS,
  countKillmail,
  foldKillmailTar,
  mergeDestroyedDay,
  type DestroyedTally,
} from './destroyedPerDay.js';

const KILLMAIL = {
  victim: {
    ship_type_id: 100,
    items: [
      { item_type_id: 200, quantity_destroyed: 2 },
      { item_type_id: 201, quantity_dropped: 5 },
      {
        item_type_id: 300,
        quantity_destroyed: 1,
        items: [{ item_type_id: 200, quantity_destroyed: 3 }],
      },
    ],
  },
};

async function tarOf(entries: Record<string, string>): Promise<Readable> {
  const archive = pack();
  for (const [name, body] of Object.entries(entries)) archive.entry({ name }, body);
  archive.finalize();
  const chunks: Buffer[] = [];
  for await (const chunk of archive) chunks.push(chunk as Buffer);
  return Readable.from([Buffer.concat(chunks)]);
}

describe('countKillmail', () => {
  it('counts the hull and destroyed items, not dropped ones, including nested cargo', () => {
    const tally: DestroyedTally = new Map();
    expect(countKillmail(KILLMAIL, tally)).toBe(true);
    expect(Object.fromEntries(tally)).toEqual({ 100: 1, 200: 5, 300: 1 });
  });

  it('skips a record with no victim', () => {
    expect(countKillmail({}, new Map())).toBe(false);
  });
});

describe('foldKillmailTar', () => {
  it('sums every json entry and ignores other files', async () => {
    const body = JSON.stringify(KILLMAIL);
    const { tally, killmails } = await foldKillmailTar(
      await tarOf({ 'killmails/1.json': body, 'killmails/2.json': body, 'README.txt': 'x' })
    );
    expect(killmails).toBe(2);
    expect(tally.get(200)).toBe(10);
  });

  it('skips an unreadable entry and keeps the rest', async () => {
    const { killmails } = await foldKillmailTar(
      await tarOf({ 'killmails/1.json': '{nope', 'killmails/2.json': JSON.stringify(KILLMAIL) })
    );
    expect(killmails).toBe(1);
  });
});

describe('mergeDestroyedDay', () => {
  it('replaces the day, keeps order and drops days past the window', () => {
    const old = '2020-01-01';
    const merged = mergeDestroyedDay(
      { [old]: 1, '2026-12-01': 4, '2026-12-02': 9 },
      '2026-12-02',
      5
    );
    expect(merged).toEqual({ '2026-12-01': 4, '2026-12-02': 5 });
    expect(DESTROYED_WINDOW_DAYS).toBe(400);
  });
});

describe('destroyedShardKey', () => {
  it('shards by type id', () => {
    expect(destroyedShardKey(1024 + 7)).toBe('destroyed-per-day/shards/7.json');
  });
});
