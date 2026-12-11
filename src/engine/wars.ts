import { isRecord } from './guards';

export interface WarParty {
  corporationId?: number;
  allianceId?: number;
  iskDestroyed: number;
  shipsKilled: number;
}

export interface WarAlly {
  corporationId?: number;
  allianceId?: number;
}

export interface StoredWar {
  id: number;
  declared: number;
  started?: number;
  finished?: number;
  mutual: boolean;
  openForAllies: boolean;
  aggressor: WarParty;
  defender: WarParty;
  allies: WarAlly[];
}

export interface StoredWars {
  updatedAt: number;
  wars: StoredWar[];
}

export type WarEntityIds = WarAlly;

export type WarStatus =
  | { kind: 'pending'; startsIn: number | null }
  | { kind: 'active'; endsIn: number | null }
  | { kind: 'over' };

export function warStatus(war: StoredWar, now: number): WarStatus {
  if (war.finished !== undefined && war.finished <= now) return { kind: 'over' };
  if (war.started === undefined) return { kind: 'pending', startsIn: null };
  if (war.started > now) return { kind: 'pending', startsIn: war.started - now };
  return { kind: 'active', endsIn: war.finished === undefined ? null : war.finished - now };
}

export type WarSide = 'defender' | 'ally';

export interface WarAgainstMe {
  war: StoredWar;
  side: WarSide;
  status: Exclude<WarStatus, { kind: 'over' }>;
  against: WarEntityIds;
}

function matches(
  party: { corporationId?: number; allianceId?: number },
  me: WarEntityIds
): boolean {
  return (
    (me.corporationId !== undefined && party.corporationId === me.corporationId) ||
    (me.allianceId !== undefined && party.allianceId === me.allianceId)
  );
}

function sideFor(war: StoredWar, me: WarEntityIds): WarSide | null {
  if (matches(war.aggressor, me)) return null;
  if (matches(war.defender, me)) return 'defender';
  return war.allies.some((ally) => matches(ally, me)) ? 'ally' : null;
}

export function warsAgainst(
  wars: readonly StoredWar[],
  parties: readonly WarEntityIds[],
  now: number
): WarAgainstMe[] {
  const hits: { hit: WarAgainstMe; rank: number }[] = [];
  for (const war of wars) {
    const status = warStatus(war, now);
    if (status.kind === 'over') continue;
    for (const [rank, against] of parties.entries()) {
      const side = sideFor(war, against);
      if (side === null) continue;
      hits.push({ hit: { war, side, status, against }, rank });
      break;
    }
  }
  return hits
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        Number(b.hit.status.kind === 'active') - Number(a.hit.status.kind === 'active') ||
        b.hit.war.declared - a.hit.war.declared
    )
    .map(({ hit }) => hit);
}

export interface OpenWars {
  active: number;
  pending: number;
  opponents: WarEntityIds[];
}

export function warPartyKey(party: WarEntityIds): string {
  return party.allianceId !== undefined
    ? `alliance:${party.allianceId}`
    : `corporation:${party.corporationId ?? ''}`;
}

function partyIds(party: WarEntityIds): WarEntityIds {
  return {
    ...(party.corporationId === undefined ? {} : { corporationId: party.corporationId }),
    ...(party.allianceId === undefined ? {} : { allianceId: party.allianceId }),
  };
}

function opponentsIn(war: StoredWar, me: WarEntityIds): readonly WarEntityIds[] | null {
  if (matches(war.aggressor, me)) return [war.defender, ...war.allies];
  if (matches(war.defender, me) || war.allies.some((ally) => matches(ally, me))) {
    return [war.aggressor];
  }
  return null;
}

export function openWarsOf(
  wars: readonly StoredWar[],
  me: WarEntityIds,
  now: number
): OpenWars | null {
  const hits: { active: boolean; declared: number; opponents: readonly WarEntityIds[] }[] = [];
  for (const war of wars) {
    const status = warStatus(war, now);
    if (status.kind === 'over') continue;
    const opponents = opponentsIn(war, me);
    if (opponents === null) continue;
    hits.push({ active: status.kind === 'active', declared: war.declared, opponents });
  }
  if (hits.length === 0) return null;
  hits.sort((a, b) => Number(b.active) - Number(a.active) || b.declared - a.declared);
  const byKey = new Map<string, WarEntityIds>();
  for (const party of hits.flatMap((hit) => hit.opponents)) {
    const key = warPartyKey(party);
    if (!byKey.has(key)) byKey.set(key, partyIds(party));
  }
  const active = hits.filter((hit) => hit.active).length;
  return { active, pending: hits.length - active, opponents: [...byKey.values()] };
}

const isNum = (value: unknown): value is number =>
  typeof value === 'number' && !Number.isNaN(value);
const optNum = (value: unknown): value is number | undefined => value === undefined || isNum(value);

function isParty(value: unknown): value is WarParty {
  return (
    isRecord(value) &&
    optNum(value.corporationId) &&
    optNum(value.allianceId) &&
    isNum(value.iskDestroyed) &&
    isNum(value.shipsKilled)
  );
}

function isAlly(value: unknown): value is WarAlly {
  return isRecord(value) && optNum(value.corporationId) && optNum(value.allianceId);
}

function isStoredWar(value: unknown): value is StoredWar {
  return (
    isRecord(value) &&
    isNum(value.id) &&
    isNum(value.declared) &&
    optNum(value.started) &&
    optNum(value.finished) &&
    typeof value.mutual === 'boolean' &&
    typeof value.openForAllies === 'boolean' &&
    isParty(value.aggressor) &&
    isParty(value.defender) &&
    Array.isArray(value.allies) &&
    value.allies.every(isAlly)
  );
}

export function parseStoredWars(doc: unknown): StoredWars | null {
  if (!isRecord(doc) || !isNum(doc.updatedAt) || !Array.isArray(doc.wars)) return null;
  return { updatedAt: doc.updatedAt, wars: doc.wars.filter(isStoredWar) };
}

function isoMs(value: unknown): number | undefined {
  if (typeof value !== 'string') return undefined;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? undefined : ms;
}

function entityIds(value: Record<string, unknown>): WarAlly {
  return {
    ...(isNum(value.corporation_id) ? { corporationId: value.corporation_id } : {}),
    ...(isNum(value.alliance_id) ? { allianceId: value.alliance_id } : {}),
  };
}

function esiParty(value: unknown): WarParty | null {
  if (!isRecord(value)) return null;
  return {
    ...entityIds(value),
    iskDestroyed: isNum(value.isk_destroyed) ? value.isk_destroyed : 0,
    shipsKilled: isNum(value.ships_killed) ? value.ships_killed : 0,
  };
}

export function parseEsiWar(body: unknown): StoredWar | null {
  if (!isRecord(body)) return null;
  const declared = isoMs(body.declared);
  const aggressor = esiParty(body.aggressor);
  const defender = esiParty(body.defender);
  if (!isNum(body.id) || declared === undefined || aggressor === null || defender === null) {
    return null;
  }
  const started = isoMs(body.started);
  const finished = isoMs(body.finished);
  return {
    id: body.id,
    declared,
    ...(started === undefined ? {} : { started }),
    ...(finished === undefined ? {} : { finished }),
    mutual: body.mutual === true,
    openForAllies: body.open_for_allies === true,
    aggressor,
    defender,
    allies: Array.isArray(body.allies) ? body.allies.filter(isRecord).map(entityIds) : [],
  };
}
