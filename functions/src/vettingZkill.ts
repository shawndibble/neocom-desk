import { ESI_USER_AGENT } from './esiClient.js';
import { isFiniteNumber, isPlainRecord } from './guards.js';
import { DAY_MS } from './timeConstants.js';
import {
  VETTING_KILLS_PER_SIDE,
  VETTING_KILLS_WINDOW_DAYS,
  type VettingKill,
  type VettingKillSide,
  type VettingRawRow,
} from './vettingEngine.js';

export const VETTING_ZKILL_TIMEOUT_MS = 15_000;
const ZKILL_API = 'https://zkillboard.com/api';
const SIDE_CHARACTERS_MAX = 20;
const SIDE_GROUPS_MAX = 60;

export interface VettingKillRead {
  kills: VettingKill[];
  raw: VettingRawRow[];
}

export interface VettingKillReader {
  read(characterId: number): Promise<VettingKillRead | null>;
}

interface ParsedKill {
  kill: VettingKill;
  raw: VettingRawRow;
}

const id = (value: unknown): number | null => (isFiniteNumber(value) && value > 0 ? value : null);

function hasKillmailShape(entry: unknown): boolean {
  return (
    isPlainRecord(entry) &&
    id(entry.killmail_id) !== null &&
    isPlainRecord(entry.victim) &&
    Array.isArray(entry.attackers)
  );
}

function emptySide(): VettingKillSide {
  return { characterIds: [], corporationIds: [], allianceIds: [] };
}

function sideOf(parties: readonly Record<string, unknown>[]): VettingKillSide {
  const side = emptySide();
  const add = (list: number[], value: unknown, max = Infinity) => {
    const found = id(value);
    if (found !== null && !list.includes(found) && list.length < max) list.push(found);
  };
  for (const party of parties) {
    add(side.characterIds, party.character_id, SIDE_CHARACTERS_MAX);
    add(side.corporationIds, party.corporation_id, SIDE_GROUPS_MAX);
    add(side.allianceIds, party.alliance_id, SIDE_GROUPS_MAX);
  }
  return side;
}

function parseOne(
  body: unknown,
  characterId: number,
  side: 'kill' | 'loss',
  cutoff: number
): ParsedKill | null {
  if (!isPlainRecord(body)) return null;
  const killmailId = id(body.killmail_id);
  const at = typeof body.killmail_time === 'string' ? Date.parse(body.killmail_time) : Number.NaN;
  if (killmailId === null || !Number.isFinite(at) || at < cutoff) return null;
  if (!isPlainRecord(body.victim) || !Array.isArray(body.attackers)) return null;
  const victim = body.victim;
  const attackers = body.attackers.filter(isPlainRecord);
  const players = attackers.filter((attacker) => id(attacker.character_id) !== null);
  const value = isPlainRecord(body.zkb) ? id(body.zkb.totalValue) : null;

  let shipTypeId: number | null;
  let lead: Record<string, unknown> | undefined;
  let opposing: VettingKillSide;
  let alongside: VettingKillSide;
  let solo = false;
  if (side === 'kill') {
    const mine = attackers.find((attacker) => attacker.character_id === characterId);
    shipTypeId = id(mine?.ship_type_id);
    lead = victim;
    opposing = sideOf([victim]);
    const others = players.filter((attacker) => attacker.character_id !== characterId);
    alongside = sideOf(attackers.filter((attacker) => attacker !== mine));
    solo = others.length === 0;
  } else {
    shipTypeId = id(victim.ship_type_id);
    lead = attackers.find((attacker) => attacker.final_blow === true) ?? players[0] ?? attackers[0];
    opposing = sideOf(attackers);
    alongside = emptySide();
  }

  const partyId = id(lead?.character_id);
  const corporationId = id(lead?.corporation_id);
  const allianceId = id(lead?.alliance_id);
  const iso = new Date(at).toISOString();
  const raw: VettingRawRow = { characterId, at: iso, what: side };
  if (partyId !== null) raw.partyId = partyId;
  if (value !== null) raw.amount = value;
  if (corporationId !== null) raw.corporationId = corporationId;
  if (allianceId !== null) raw.allianceId = allianceId;
  raw.killmailId = killmailId;
  const systemId = id(body.solar_system_id);
  if (shipTypeId !== null) raw.shipTypeId = shipTypeId;
  if (systemId !== null) raw.systemId = systemId;
  raw.solo = solo;
  return {
    kill: {
      killmailId,
      at: iso,
      side,
      shipTypeId,
      systemId,
      value,
      solo,
      partyId,
      opposing,
      alongside,
    },
    raw,
  };
}

export function parseZkillList(
  body: readonly unknown[],
  characterId: number,
  side: 'kill' | 'loss',
  now: number
): ParsedKill[] {
  const cutoff = now - VETTING_KILLS_WINDOW_DAYS * DAY_MS;
  const rows: ParsedKill[] = [];
  for (const entry of body) {
    const parsed = parseOne(entry, characterId, side, cutoff);
    if (parsed) rows.push(parsed);
  }
  return rows.sort((a, b) => b.kill.at.localeCompare(a.kill.at)).slice(0, VETTING_KILLS_PER_SIDE);
}

export function zkillVettingReader(
  fetchImpl: typeof fetch = fetch,
  now: () => number = Date.now
): VettingKillReader {
  async function list(path: string): Promise<unknown[] | null> {
    try {
      const response = await fetchImpl(`${ZKILL_API}/${path}/`, {
        headers: { 'User-Agent': ESI_USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(VETTING_ZKILL_TIMEOUT_MS),
      });
      if (!response.ok) return null;
      const body: unknown = await response.json();
      if (!Array.isArray(body)) return null;
      return body.length > 0 && !body.some(hasKillmailShape) ? null : body;
    } catch {
      return null;
    }
  }

  return {
    async read(characterId) {
      const [kills, losses] = await Promise.all([
        list(`kills/characterID/${characterId}`),
        list(`losses/characterID/${characterId}`),
      ]);
      if (kills === null || losses === null) return null;
      const parsed = [
        ...parseZkillList(kills, characterId, 'kill', now()),
        ...parseZkillList(losses, characterId, 'loss', now()),
      ];
      return { kills: parsed.map((row) => row.kill), raw: parsed.map((row) => row.raw) };
    },
  };
}
