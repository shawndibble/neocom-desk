#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { measureBoot, parsePrevious, summaryLine } from './lib/bootSize.mjs';

const saved = process.argv[2];
const size = measureBoot('dist');
const previous = saved && existsSync(saved) ? parsePrevious(readFileSync(saved, 'utf8')) : null;
console.log(summaryLine(size, previous));

if (saved) {
  mkdirSync(dirname(saved), { recursive: true });
  writeFileSync(saved, JSON.stringify({ total: size.js + size.css, sha: process.env.GITHUB_SHA }));
}
