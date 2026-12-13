import { describe, expect, it } from 'vitest';
import {
  FLEET_OP_LIMITS,
  accessFor,
  closeAt,
  closeTimes,
  entryForViewer,
  linkView,
  opAttendanceFor,
  parseAttendanceUpload,
  parseCloseInput,
  parsePublishInput,
  parseSetEntryInput,
  type StoredFleetOp,
} from './fleetOps.js';
import { inFleetNow } from './fleetModel.js';
import { DAY_MS } from './timeConstants.js';

const OP_ID = '0f8fad5b-d9cb-469f-a165-70867728950e';
const NOW = Date.parse('2026-12-13T12:00:00Z');

const header = (over: Record<string, unknown> = {}) => ({
  name: 'Home defence',
  type: 'combat',
  audience: { kind: 'corp', id: '98000001', name: 'Corp' },
  startsAt: NOW,
  formUp: 'Jita',
  briefing: '',
  calendarEventId: null,
  fits: [],
  takesSignUps: true,
  hasWaitlist: true,
  pilotLimit: 256,
  bossId: 1,
  fleetId: null,
  startedAt: null,
  endedAt: null,
  ...over,
});

const op = (over: Partial<StoredFleetOp> = {}): StoredFleetOp => ({
  ...parsePublishInput({ opId: OP_ID, create: true, header: header() }).header,
  id: OP_ID,
  creatorUid: 'char:1',
  creatorOwnerHash: 'h1',
  creatorId: 1,
  creatorName: 'Creator',
  bossName: 'Boss',
  audienceKey: 'corp:98000001',
  watcherIds: [1],
  attendeeIds: [],
  rosterIds: [],
  signUpCount: 0,
  waitingCount: 0,
  lastReadAt: null,
  visibleUntil: Number.MAX_SAFE_INTEGER,
  sweepAt: null,
  deletedAt: null,
  updatedAt: NOW,
  headerStamp: NOW,
  ...over,
});

const facts = (over: Partial<Parameters<typeof accessFor>[1]> = {}) => ({
  characterIds: [2],
  owners: [{ uid: 'char:2', ownerHash: 'h2' }],
  member: false,
  officer: false,
  ...over,
});

const skills = { missing: [{ skillTypeId: 3300, level: 5 }], canFlyFitIds: [] };

const entry = (characterId: number) => ({
  characterId,
  name: `Pilot ${characterId}`,
  role: 'dps' as const,
  shipTypeId: 587,
  fitId: null,
  eft: null,
  skills,
  at: NOW,
});

describe('parsePublishInput', () => {
  it('rejects an id that is not a UUID, a private audience and an oversized field', () => {
    expect(() => parsePublishInput({ opId: 'abc', create: true, header: header() })).toThrow();
    expect(() =>
      parsePublishInput({
        opId: OP_ID,
        create: true,
        header: header({ audience: { kind: 'private', id: null, name: '' } }),
      })
    ).toThrow();
    expect(() =>
      parsePublishInput({
        opId: OP_ID,
        create: true,
        header: header({ briefing: 'x'.repeat(FLEET_OP_LIMITS.briefing + 1) }),
      })
    ).toThrow();
  });

  it('requires a numeric id for corp and alliance audiences and drops it for link', () => {
    expect(() =>
      parsePublishInput({
        opId: OP_ID,
        create: true,
        header: header({ audience: { kind: 'corp', id: 'abc', name: 'x' } }),
      })
    ).toThrow();
    const link = parsePublishInput({
      opId: OP_ID,
      create: true,
      header: header({ audience: { kind: 'link', id: 'zzz', name: '' } }),
    });
    expect(link.header.audience).toEqual({ kind: 'link', id: null, name: '' });
  });

  it('keeps only known fields', () => {
    const parsed = parsePublishInput({
      opId: OP_ID,
      create: true,
      header: header({ creatorUid: 'char:999', signUps: [1] }),
    });
    expect(parsed.header).not.toHaveProperty('creatorUid');
    expect(parsed.header).not.toHaveProperty('signUps');
  });
});

describe('parseSetEntryInput', () => {
  it('never reads a character, name or time from the payload', () => {
    const parsed = parseSetEntryInput({
      opId: OP_ID,
      list: 'signup',
      entry: { ...entry(99), answer: 'coming' },
    });
    expect(parsed.entry).not.toHaveProperty('characterId');
    expect(parsed.entry).not.toHaveProperty('name');
    expect(parsed.entry).not.toHaveProperty('at');
  });

  it('accepts a withdrawal', () => {
    expect(parseSetEntryInput({ opId: OP_ID, list: 'waitlist', entry: null }).entry).toBeNull();
  });
});

describe('parseCloseInput', () => {
  it('accepts a reopen', () => {
    expect(parseCloseInput({ opId: OP_ID, change: 'reopen', at: 0 }).change).toBe('reopen');
  });
});

describe('parseAttendanceUpload', () => {
  const span = { from: 1, to: 2, shipTypeId: 587, systemId: 30000142 };

  it('bounds the total number of spans', () => {
    const pilots = [
      { characterId: 5, spans: Array.from({ length: FLEET_OP_LIMITS.spans + 1 }, () => span) },
    ];
    expect(() =>
      parseAttendanceUpload({
        opId: OP_ID,
        fleetId: null,
        attendance: { pilots, lastReadAt: 2, gaps: [] },
      })
    ).toThrow();
  });

  it('rejects a pilot listed twice and a reading later than the clock allows', () => {
    const attendance = {
      pilots: [
        { characterId: 5, spans: [span] },
        { characterId: 5, spans: [span] },
      ],
      lastReadAt: 2,
      gaps: [],
    };
    expect(() => parseAttendanceUpload({ opId: OP_ID, fleetId: null, attendance })).toThrow();
  });
});

describe('accessFor', () => {
  it('gives the creator, boss and officer everything', () => {
    expect(
      accessFor(
        op(),
        facts({ owners: [{ uid: 'char:1', ownerHash: 'h1' }], characterIds: [1], member: true })
      )
    ).toBe('full');
    expect(accessFor(op({ bossId: 2 }), facts())).toBe('full');
    expect(accessFor(op(), facts({ officer: true }))).toBe('full');
  });

  it('gives a sold creator Character nothing', () => {
    const sold = facts({
      owners: [{ uid: 'char:1', ownerHash: 'new' }],
      characterIds: [1],
      member: true,
    });
    expect(accessFor(op(), sold)).toBe('audience');
  });

  it('hands a corp op to the corp: a creator who left sees nothing', () => {
    expect(
      accessFor(op(), facts({ owners: [{ uid: 'char:1', ownerHash: 'h1' }], characterIds: [1] }))
    ).toBeNull();
    expect(
      accessFor(
        op({ audience: { kind: 'link', id: null, name: '' }, audienceKey: 'link' }),
        facts({ owners: [{ uid: 'char:1', ownerHash: 'h1' }], characterIds: [1] })
      )
    ).toBe('full');
  });

  it('gives an audience member the audience view and a stranger nothing', () => {
    expect(accessFor(op(), facts({ member: true }))).toBe('audience');
    expect(accessFor(op(), facts())).toBeNull();
    expect(accessFor(op({ watcherIds: [1, 2] }), facts())).toBeNull();
  });

  it('lets a pilot seen in fleet, or signed up on a link op, look as a guest', () => {
    expect(accessFor(op({ rosterIds: [2] }), facts())).toBe('guest');
    expect(accessFor(op({ attendeeIds: [2] }), facts())).toBe('guest');
    expect(
      accessFor(op({ audience: { kind: 'link', id: null, name: '' }, watcherIds: [1, 2] }), facts())
    ).toBe('guest');
  });

  it('shows nobody a deleted op', () => {
    expect(accessFor(op({ deletedAt: NOW }), facts({ officer: true }))).toBeNull();
  });
});

describe('redaction', () => {
  it('keeps another pilot’s skill report from everyone but full access', () => {
    expect(entryForViewer(entry(7), 'audience', new Set([2])).skills).toBeNull();
    expect(entryForViewer(entry(2), 'audience', new Set([2])).skills).toEqual(skills);
    expect(entryForViewer(entry(7), 'full', new Set([2])).skills).toEqual(skills);
  });

  const span = (to: number) => ({ from: 0, to, shipTypeId: 587, systemId: 30000142 });
  const attendance = {
    pilots: [
      { characterId: 2, spans: [span(10)] },
      { characterId: 3, spans: [span(20)] },
      { characterId: 4, spans: [span(5)] },
      { characterId: 5, spans: [span(20)] },
    ],
    lastReadAt: 20,
    gaps: [],
  };

  it('reads who is in fleet now', () => {
    expect(inFleetNow(attendance)).toEqual([3, 5]);
  });

  it('gives a pilot in a live fleet the current roster and their own record', () => {
    const seen = opAttendanceFor(
      op({ startedAt: 0, rosterIds: [3, 5] }),
      attendance,
      'audience',
      new Set([3, 4])
    );
    expect(seen.pilots.map((p) => p.characterId)).toEqual([3, 4, 5]);
    expect(seen.gaps).toEqual([]);
  });

  it('tells everyone when tracking was down on an op that reimburses losses', () => {
    const gaps = [{ from: 6, to: 9 }];
    const paying = op({
      startedAt: 0,
      reimbursement: { name: 'x', percentage: 50, maxIsk: null, windowDays: 7, overrides: [] },
    });
    const seen = opAttendanceFor(paying, { ...attendance, gaps }, 'guest', new Set([2]));
    expect(seen.gaps).toEqual(gaps);
  });

  it('gives a pilot outside the fleet only their own record', () => {
    const seen = opAttendanceFor(
      op({ startedAt: 0, rosterIds: [3, 5] }),
      attendance,
      'audience',
      new Set([2])
    );
    expect(seen.pilots.map((p) => p.characterId)).toEqual([2]);
  });

  it('never tells the public page or a guest that other pilots are active', () => {
    const open = op({
      audience: { kind: 'link', id: null, name: '' },
      headerStamp: NOW,
      updatedAt: NOW + 500,
    });
    expect(linkView(open, [], []).updatedAt).toBe(NOW);
  });

  it('shows the public page no other pilot, boss, fleet or calendar event', () => {
    const view = linkView(
      op({
        audience: { kind: 'link', id: null, name: '' },
        bossId: 9,
        fleetId: 123,
        calendarEventId: 4,
        signUpCount: 12,
      }),
      [{ ...entry(2), answer: 'coming' }],
      []
    );
    expect(view.bossId).toBe(1);
    expect(view.bossName).toBe('Creator');
    expect(view.fleetId).toBeNull();
    expect(view.calendarEventId).toBeNull();
    expect(view.attendance).toBeNull();
    expect(view.signUps.map((s) => s.characterId)).toEqual([2]);
    expect(Object.keys(view)).not.toContain('signUpCount');
    expect(Object.keys(view)).not.toContain('watcherIds');
  });
});

describe('closeTimes', () => {
  it('keeps an open op visible and unswept', () => {
    expect(closeTimes({ startedAt: null, endedAt: null }, null, NOW)).toEqual({
      visibleUntil: Number.MAX_SAFE_INTEGER,
      sweepAt: null,
    });
  });

  const open = { startedAt: NOW, endedAt: null };

  it('looks at a started op again a day after it was last read, started or reopened', () => {
    expect(closeTimes(open, null, NOW).sweepAt).toBe(NOW + DAY_MS);
    expect(closeTimes(open, NOW + 500, NOW + 1000).sweepAt).toBe(NOW + 500 + DAY_MS);
    expect(closeTimes({ ...open, reopenedAt: NOW + 700 }, null, NOW + 1000).sweepAt).toBe(
      NOW + 700 + DAY_MS
    );
  });

  it('counts 30 days from the end, never from a future end', () => {
    const ended = (endedAt: number) => closeTimes({ startedAt: null, endedAt }, null, NOW).sweepAt;
    expect(ended(NOW - DAY_MS)).toBe(NOW + 29 * DAY_MS);
    expect(ended(NOW + 90 * DAY_MS)).toBe(NOW + 30 * DAY_MS);
  });
});

describe('closeAt', () => {
  it('keeps a close time between the start, or a week ago, and now', () => {
    expect(closeAt(0, NOW - DAY_MS, NOW)).toBe(NOW - DAY_MS);
    expect(closeAt(0, null, NOW)).toBe(NOW - 7 * DAY_MS);
    expect(closeAt(0, 0, NOW)).toBe(NOW - 7 * DAY_MS);
    expect(closeAt(NOW + DAY_MS, NOW - DAY_MS, NOW)).toBe(NOW);
    expect(closeAt(NOW - 1000, NOW - DAY_MS, NOW)).toBe(NOW - 1000);
    expect(closeAt(0, NOW + DAY_MS, NOW)).toBe(NOW);
  });
});
