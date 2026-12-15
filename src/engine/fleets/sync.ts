import type { FleetAudienceKind, FleetOpView } from '../../../functions/src/fleetModel';
import { EMPTY_ATTENDANCE, type Attendance } from './attendance';
import type { LossClaim } from './reimbursement';
import type { FleetOp, FleetRole, FleetSignUp, FleetWaiter } from './types';

const HEADER_KEYS = [
  'name',
  'type',
  'audience',
  'startsAt',
  'formUp',
  'briefing',
  'calendarEventId',
  'fits',
  'takesSignUps',
  'hasWaitlist',
  'pilotLimit',
  'bossId',
  'fleetId',
  'startedAt',
  'endedAt',
  'reimbursement',
] as const;

export type FleetHeader = Pick<FleetOp, (typeof HEADER_KEYS)[number]>;

export interface FleetServerBase {
  updatedAt: number;
  headerStamp: number;
  header: FleetHeader;
  signUps: FleetSignUp[];
  waiting: FleetWaiter[];
  lastReadAt: number | null;
}

export type FleetOpRecord = FleetOp & { server?: FleetServerBase };

export type RemoteFleetOp = FleetOpView<FleetAudienceKind, FleetSignUp, FleetWaiter>;

export type FleetList = 'signup' | 'waitlist';

export type FleetCommand =
  | { kind: 'publish'; as: number; create: boolean; base: number | null; header: FleetHeader }
  | { kind: 'close'; as: number; change: 'end' | 'reopen' | 'delete'; at: number }
  | {
      kind: 'entry';
      as: number;
      list: FleetList;
      characterId: number;
      entry: FleetSignUp | FleetWaiter | null;
    }
  | {
      kind: 'manage';
      as: number;
      list: FleetList;
      characterId: number;
      change: { kind: 'remove' } | { kind: 'role'; role: FleetRole } | { kind: 'at'; at: number };
    }
  | { kind: 'attendance'; as: number; fleetId: number | null; attendance: Attendance };

export function headerOf(op: FleetHeader): FleetHeader {
  return {
    ...(Object.fromEntries(HEADER_KEYS.map((key) => [key, op[key]])) as FleetHeader),
    reimbursement: op.reimbursement ?? null,
  };
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => [k, canonical(v)])
  );
}

const same = (a: unknown, b: unknown) =>
  JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

const contentOf = (entry: FleetWaiter) => ({ ...entry, at: 0, name: '' });

const byPilot = <T extends { characterId: number }>(rows: readonly T[]) =>
  new Map(rows.map((row) => [row.characterId, row]));

const LISTS = [
  { list: 'signup', key: 'signUps' },
  { list: 'waitlist', key: 'waiting' },
] as const;

const isClosed = (header: FleetHeader) => header.endedAt !== null;

function entryCommands(
  op: FleetOpRecord,
  mine: ReadonlySet<number>,
  manager: number | null
): FleetCommand[] {
  const commands: FleetCommand[] = [];
  for (const { list, key } of LISTS) {
    if (list === 'waitlist' && isClosed(op)) continue;
    const local = byPilot<FleetWaiter>(op[key]);
    const base = byPilot<FleetWaiter>(op.server?.[key] ?? []);
    for (const characterId of new Set([...base.keys(), ...local.keys()])) {
      const next = local.get(characterId);
      const held = base.get(characterId);
      const own = mine.has(characterId);
      const manage = (change: Extract<FleetCommand, { kind: 'manage' }>['change']) => {
        if (manager !== null) {
          commands.push({ kind: 'manage', as: manager, list, characterId, change });
        }
      };
      const send = (entry: FleetWaiter | null) =>
        commands.push({ kind: 'entry', as: characterId, list, characterId, entry });
      if (!next) {
        if (own) send(null);
        else manage({ kind: 'remove' });
        continue;
      }
      if (!held) {
        if (own) send(next);
        continue;
      }
      if (next.at !== held.at) manage({ kind: 'at', at: next.at });
      if (same(contentOf(next), contentOf(held))) continue;
      if (own) send(next);
      else if (next.role !== held.role) manage({ kind: 'role', role: next.role });
    }
  }
  return commands;
}

export function planPush(op: FleetOpRecord, mine: ReadonlySet<number>): FleetCommand[] {
  const creator = mine.has(op.characterId) ? op.characterId : null;
  const boss = mine.has(op.bossId) ? op.bossId : null;
  const base = op.server;
  if (op.audience.kind === 'private') {
    return base && creator !== null
      ? [{ kind: 'close', as: creator, change: 'delete', at: 0 }]
      : [];
  }
  if (!base && creator === null) return [];
  const commands: FleetCommand[] = [];
  const header = headerOf(op);
  const { refusal } = op;
  const invalid = refusal?.reason === 'invalid-argument' ? refusal : undefined;
  if (!base && invalid?.of === 'publish' && same(header, headerOf(invalid.header))) return [];
  if (creator !== null && (!base || !same(header, base.header))) {
    const stamp = base?.headerStamp ?? null;
    commands.push({ kind: 'publish', as: creator, create: !base, base: stamp, header });
  } else if (creator === null && boss !== null && base) {
    if (op.endedAt !== null && base.header.endedAt === null) {
      commands.push({ kind: 'close', as: boss, change: 'end', at: op.endedAt });
    } else if (op.endedAt === null && base.header.endedAt !== null) {
      commands.push({ kind: 'close', as: boss, change: 'reopen', at: 0 });
    }
  }
  const manager = creator ?? boss;
  commands.push(...entryCommands(op, mine, manager));
  const { lastReadAt } = op.attendance;
  if (
    manager !== null &&
    op.startedAt !== null &&
    lastReadAt !== null &&
    lastReadAt > (base?.lastReadAt ?? -1) &&
    !(invalid?.of === 'attendance' && invalid.lastReadAt === lastReadAt)
  ) {
    commands.push({
      kind: 'attendance',
      as: boss ?? manager,
      fleetId: op.fleetId,
      attendance: op.attendance,
    });
  }
  return commands;
}

const replace = <T extends { characterId: number }>(
  rows: readonly T[],
  characterId: number,
  next: T | undefined
): T[] => [...rows.filter((r) => r.characterId !== characterId), ...(next ? [next] : [])];

export function ackPush(
  base: FleetServerBase | undefined,
  command: FleetCommand,
  headerStamp?: number
): FleetServerBase | undefined {
  if (command.kind === 'publish') {
    const held = base ?? {
      updatedAt: 0,
      headerStamp: 0,
      signUps: [],
      waiting: [],
      lastReadAt: null,
    };
    return { ...held, headerStamp: headerStamp ?? held.headerStamp, header: command.header };
  }
  if (!base) return undefined;
  switch (command.kind) {
    case 'close':
      return command.change === 'delete'
        ? undefined
        : {
            ...base,
            header: { ...base.header, endedAt: command.change === 'end' ? command.at : null },
          };
    case 'attendance':
      return { ...base, lastReadAt: command.attendance.lastReadAt };
    case 'entry':
    case 'manage': {
      const key = command.list === 'signup' ? 'signUps' : 'waiting';
      const rows: FleetWaiter[] = base[key];
      const held = rows.find((r) => r.characterId === command.characterId);
      let next: FleetWaiter | undefined;
      if (command.kind === 'entry') next = command.entry ?? undefined;
      else if (held && command.change.kind === 'at') next = { ...held, at: command.change.at };
      else if (held && command.change.kind === 'role') {
        next = { ...held, role: command.change.role };
      }
      return { ...base, [key]: replace(rows, command.characterId, next) };
    }
  }
}

function mergeEntries<T extends FleetWaiter>(
  local: readonly T[],
  base: readonly T[],
  remote: readonly T[],
  takes: (characterId: number) => boolean,
  manages: boolean
): T[] {
  const mineNow = byPilot(local);
  const held = byPilot(base);
  const theirs = byPilot(remote);
  const view = (row: T | undefined) => row && (manages ? { ...row, name: '' } : contentOf(row));
  const ids = new Set([...mineNow.keys(), ...theirs.keys()]);
  return [...ids].flatMap((id) => {
    const next = mineNow.get(id);
    const row = takes(id) && same(view(next), view(held.get(id))) ? theirs.get(id) : next;
    return row ? [row] : [];
  });
}

function mergeAttendance(local: Attendance, remote: RemoteFleetOp): Attendance {
  const next = remote.attendance;
  if (!next || (next.lastReadAt ?? -1) <= (local.lastReadAt ?? -1)) return local;
  if (remote.attendanceFull) return next;
  const pilots = new Map(local.pilots.map((p) => [p.characterId, p.spans]));
  for (const { characterId, spans } of next.pilots) {
    const byStart = new Map((pilots.get(characterId) ?? []).map((s) => [s.from, s]));
    for (const span of spans) byStart.set(span.from, span);
    pilots.set(
      characterId,
      [...byStart.values()].sort((a, b) => a.from - b.from)
    );
  }
  return {
    pilots: [...pilots].map(([characterId, spans]) => ({ characterId, spans })),
    lastReadAt: next.lastReadAt,
    gaps: [...new Map([...local.gaps, ...next.gaps].map((gap) => [gap.from, gap])).values()].sort(
      (a, b) => a.from - b.from
    ),
  };
}

const guestHeader = (remote: RemoteFleetOp, known: FleetHeader): FleetHeader => ({
  ...headerOf(remote),
  bossId: known.bossId,
  fleetId: known.fleetId,
  calendarEventId: known.calendarEventId,
});

export function mergeRemote(
  local: FleetOpRecord | undefined,
  remote: RemoteFleetOp,
  mine: ReadonlySet<number>,
  entriesOf?: ReadonlySet<number>
): FleetOpRecord {
  const base = local?.server;
  const header =
    remote.guest && local ? guestHeader(remote, base?.header ?? local) : headerOf(remote);
  const rows = <T extends FleetWaiter>(held: readonly T[], theirs: T[]): T[] =>
    remote.guest && entriesOf
      ? [...held.filter((row) => !entriesOf.has(row.characterId)), ...theirs]
      : theirs;
  const server: FleetServerBase = {
    updatedAt: remote.guest ? (base?.updatedAt ?? 0) : remote.updatedAt,
    headerStamp: remote.headerStamp,
    header,
    signUps: rows(base?.signUps ?? [], remote.signUps),
    waiting: rows(base?.waiting ?? [], remote.waiting),
    lastReadAt: remote.attendance?.lastReadAt ?? (remote.guest ? (base?.lastReadAt ?? null) : null),
  };
  const reopenedAt = Math.max(local?.reopenedAt ?? 0, remote.reopenedAt ?? 0);
  if (!local) {
    return {
      ...header,
      ...(reopenedAt ? { reopenedAt } : {}),
      id: remote.id,
      characterId: remote.creatorId,
      creatorName: remote.creatorName,
      bossName: remote.bossName,
      trackStatus: 'off',
      attendance: remote.attendance ?? EMPTY_ATTENDANCE,
      signUps: remote.signUps,
      waiting: remote.waiting,
      ...(remote.claims ? { claims: remote.claims } : {}),
      server,
    };
  }
  const creator = mine.has(local.characterId);
  const own = headerOf(local);
  const neverShared = local.audience.kind === 'private';
  const keeps = (key: keyof FleetHeader) =>
    base ? !same(own[key], base.header[key]) : creator && !neverShared;
  const merged = Object.fromEntries(
    HEADER_KEYS.map((key) => [key, keeps(key) ? own[key] : header[key]])
  ) as FleetHeader;
  const claims = remote.claims && mergeClaims(local.claims ?? [], remote.claims);
  const manages = creator || mine.has(local.bossId);
  const takes = (id: number) => entriesOf === undefined || entriesOf.has(id);
  return {
    ...local,
    ...merged,
    ...(reopenedAt ? { reopenedAt } : {}),
    fleetId: remote.attendanceFull ? merged.fleetId : (merged.fleetId ?? local.fleetId),
    creatorName: remote.creatorName,
    bossName: merged.bossId === remote.bossId ? remote.bossName : local.bossName,
    signUps: mergeEntries(local.signUps, base?.signUps ?? [], remote.signUps, takes, manages),
    waiting: mergeEntries(local.waiting, base?.waiting ?? [], remote.waiting, takes, manages),
    attendance: mergeAttendance(local.attendance, remote),
    ...(claims ? { claims } : {}),
    server,
  };
}

export function mergeClaims(
  local: readonly LossClaim[],
  remote: readonly LossClaim[]
): LossClaim[] {
  const merged = new Map(local.map((claim) => [claim.killmailId, claim]));
  for (const claim of remote) merged.set(claim.killmailId, claim);
  return [...merged.values()];
}
