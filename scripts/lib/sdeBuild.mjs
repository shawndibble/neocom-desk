export const FUZZWORK_DUMP_URL = 'https://www.fuzzwork.co.uk/dump/';
const FUZZWORK_DUMP = /_(\d+)_(\d{8})_(\d{6})\./g;
const CCP_LATEST_URL = 'https://developers.eveonline.com/static-data/tranquility/latest.jsonl';

export function fuzzworkDumpFromListing(html) {
  const dirs = new Set([...html.matchAll(FUZZWORK_DUMP)].map((m) => `${m[1]}_${m[2]}_${m[3]}`));
  if (dirs.size === 0) throw new Error('Fuzzwork /dump/latest/ names no build-numbered dump');
  if (dirs.size > 1)
    throw new Error(`Fuzzwork /dump/latest/ names more than one dump: ${[...dirs]}`);
  const [dir] = dirs;
  return { dir, build: Number(dir.split('_')[0]) };
}

export async function fetchFuzzworkDump(userAgent) {
  const url = `${FUZZWORK_DUMP_URL}latest/`;
  const res = await fetch(url, {
    headers: { 'User-Agent': userAgent },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return fuzzworkDumpFromListing(await res.text());
}

export function ccpSdeFromJsonl(text) {
  const { buildNumber, releaseDate } = JSON.parse(text.trim().split('\n')[0]);
  if (!Number.isInteger(buildNumber)) throw new Error('_sde.jsonl has no buildNumber');
  const release = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d):(\d\d)Z$/.exec(releaseDate ?? '');
  if (!release) throw new Error('_sde.jsonl has no releaseDate');
  return {
    build: buildNumber,
    release: `${release.slice(1, 4).join('')}T${release.slice(4).join('')}Z`,
  };
}

export async function fetchCcpLatest(userAgent) {
  const res = await fetch(CCP_LATEST_URL, {
    headers: { 'User-Agent': userAgent },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${CCP_LATEST_URL}`);
  return ccpSdeFromJsonl(await res.text());
}

const MAX_FUZZWORK_LAG_DAYS = 3;

function isBehind(ccp, baked) {
  if (!baked) return true;
  if (baked.build !== ccp.build) return baked.build < ccp.build;
  return baked.release !== null && ccp.release > baked.release;
}

export function sdeUpdateDecision({ ccp, fuzzwork, baked, ccpAgeDays = 0 }) {
  const label = `build ${ccp.build} release ${ccp.release}`;
  if (!isBehind(ccp, baked)) {
    return { update: false, allowMismatch: false, reason: `${label} is already baked` };
  }
  const replaces = baked ? `build ${baked.build}` : 'an unstamped bake';
  if (ccp.build === fuzzwork) {
    return { update: true, allowMismatch: false, reason: `${label} replaces ${replaces}` };
  }
  if (ccpAgeDays > MAX_FUZZWORK_LAG_DAYS) {
    return {
      update: true,
      allowMismatch: true,
      reason: `${label} replaces ${replaces}; Fuzzwork is still on ${fuzzwork}, ${ccpAgeDays} days after CCP shipped`,
    };
  }
  return {
    update: false,
    allowMismatch: false,
    reason: `Fuzzwork is on ${fuzzwork}, CCP on ${ccp.build}: waiting for them to agree`,
  };
}
