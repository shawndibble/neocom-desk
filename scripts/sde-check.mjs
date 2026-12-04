#!/usr/bin/env node

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { USER_AGENT } from './lib/constants.mjs';
import { SCRIPTS_DIR } from './lib/paths.mjs';
import { fetchCcpLatest, fetchFuzzworkDump, sdeUpdateDecision } from './lib/sdeBuild.mjs';

const STAMP = join(SCRIPTS_DIR, 'sde-build.json');

const baked = await readFile(STAMP, 'utf8')
  .then((text) => {
    const { ccpBuild, ccpRelease } = JSON.parse(text);
    return { build: ccpBuild, release: ccpRelease ?? null };
  })
  .catch(() => null);
const [ccp, fuzzwork] = await Promise.all([
  fetchCcpLatest(USER_AGENT),
  fetchFuzzworkDump(USER_AGENT).then((dump) => dump.build),
]);
const [, y, mo, d, h, mi, s] = ccp.release.match(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/);
const shipped = Date.parse(`${y}-${mo}-${d}T${h}:${mi}:${s}Z`);
const ccpAgeDays = Math.floor((Date.now() - shipped) / 86_400_000);
const { update, allowMismatch, reason } = sdeUpdateDecision({ ccp, fuzzwork, baked, ccpAgeDays });
console.log(`update=${update}`);
console.log(`build=${ccp.build}`);
console.log(`release=${ccp.release}`);
console.log(`allow_mismatch=${allowMismatch}`);
console.log(`reason=${reason}`);
