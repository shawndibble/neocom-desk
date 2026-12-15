import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, describe, expect, it } from 'vitest';
import { measureBoot, parsePrevious, summaryLine } from './bootSize.mjs';

const files = {
  'assets/entry.js': 'export const entry = 1;'.repeat(50),
  'assets/shell.js': 'export const shell = 2;'.repeat(50),
  'assets/entry.css': '.a { color: red; }'.repeat(50),
  'assets/lazy.js': 'export const lazy = 3;'.repeat(50),
  'assets/font.woff2': 'not counted',
};

const dist = mkdtempSync(join(tmpdir(), 'boot-size-'));
mkdirSync(join(dist, 'assets'));
for (const [name, body] of Object.entries(files)) writeFileSync(join(dist, name), body);
writeFileSync(
  join(dist, 'lazy-chunks.json'),
  JSON.stringify({ entry: 'assets/entry.js', files: ['assets/lazy.js'] })
);

afterAll(() => rmSync(dist, { recursive: true, force: true }));

const gzipped = (name) => gzipSync(files[name]).length;

describe('measureBoot', () => {
  it('sums the gzip size of every js and css asset that is not lazy', () => {
    expect(measureBoot(dist)).toEqual({
      js: gzipped('assets/entry.js') + gzipped('assets/shell.js'),
      css: gzipped('assets/entry.css'),
      count: 3,
    });
  });

  it('throws when the build wrote no lazy chunk list', () => {
    expect(() => measureBoot(join(dist, 'assets'))).toThrow();
  });
});

describe('parsePrevious', () => {
  it('reads a saved total', () => {
    expect(parsePrevious('{"total":2048,"sha":"abc"}')).toEqual({ total: 2048, sha: 'abc' });
  });

  it.each([undefined, '', 'not json', 'null', '{"sha":"abc"}', '{"total":1}'])(
    'ignores %s',
    (text) => {
      expect(parsePrevious(text)).toBeNull();
    }
  );
});

describe('summaryLine', () => {
  const size = { js: 600 * 1024, css: 30 * 1024, count: 12 };

  it('prints the total and its split', () => {
    expect(summaryLine(size, null)).toBe(
      '**Boot closure (gzip):** 630.0 KiB (JS 600.0, CSS 30.0, 12 files; entry and signed-in shell, lazy chunks excluded)'
    );
  });

  it('prints the change since the saved develop build', () => {
    expect(summaryLine(size, { total: 628 * 1024, sha: '1234567890abcdef' })).toContain(
      '+2.0 KiB vs develop @ 1234567 (628.0)'
    );
    expect(summaryLine(size, { total: 631 * 1024, sha: '1234567890abcdef' })).toContain(
      '-1.0 KiB vs develop'
    );
  });
});
