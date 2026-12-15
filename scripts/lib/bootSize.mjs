import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

export function measureBoot(dist) {
  const lazy = new Set(JSON.parse(readFileSync(join(dist, 'lazy-chunks.json'), 'utf8')).files);
  const size = { js: 0, css: 0, count: 0 };
  for (const name of readdirSync(join(dist, 'assets'), { recursive: true })) {
    const file = `assets/${name.replaceAll('\\', '/')}`;
    const kind = /\.(js|css)$/.exec(file)?.[1];
    if (!kind || lazy.has(file)) continue;
    size[kind] += gzipSync(readFileSync(join(dist, file))).length;
    size.count += 1;
  }
  return size;
}

export function parsePrevious(text) {
  try {
    const saved = JSON.parse(text);
    return typeof saved?.total === 'number' && typeof saved.sha === 'string' ? saved : null;
  } catch {
    return null;
  }
}

const kib = (bytes) => (bytes / 1024).toFixed(1);

export function summaryLine({ js, css, count }, previous) {
  const total = js + css;
  const line = `**Boot closure (gzip):** ${kib(total)} KiB (JS ${kib(js)}, CSS ${kib(css)}, ${count} files; entry and signed-in shell, lazy chunks excluded)`;
  if (!previous) return line;
  const change = total - previous.total;
  return `${line}, ${change < 0 ? '' : '+'}${kib(change)} KiB vs develop @ ${previous.sha.slice(0, 7)} (${kib(previous.total)})`;
}
