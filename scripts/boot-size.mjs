#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { measureBoot, parsePrevious, summaryLine } from './lib/bootSize.mjs';

const savedPath = process.argv[2];
const size = measureBoot('dist');
const previous =
  savedPath && existsSync(savedPath) ? parsePrevious(readFileSync(savedPath, 'utf8')) : null;
console.log(summaryLine(size, previous));

if (savedPath) {
  mkdirSync(dirname(savedPath), { recursive: true });
  writeFileSync(
    savedPath,
    JSON.stringify({ total: size.js + size.css, sha: process.env.GITHUB_SHA })
  );
}
