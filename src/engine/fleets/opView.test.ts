import { describe, expect, it } from 'vitest';
import { EMPTY_ATTENDANCE, type Attendance, type AttendanceSpan } from './attendance';
import {
  attendanceRows,
  attendanceWindow,
  hullRows,
  opRoster,
  reportText,
  roleRows,
  timelineSegments,
  trackingView,
} from './opView';
import { opFixture, signUpFixture } from './testOps';
import type { FleetFit } from './types';

const MIN = 60_000;

const span = (from: number, to: number, shipTypeId = 100): AttendanceSpan => ({
  from: from * MIN,
  to: to * MIN,
  shipTypeId,
  systemId: 30000142,
});

const attendance = (patch: Partial<Attendance> = {}): Attendance => ({
  ...EMPTY_ATTENDANCE,
  ...patch,
});

const fit = (patch: Partial<FleetFit>): FleetFit => ({
  id: 'f',
  name: 'Fit',
  shipTypeId: 100,
  role: 'dps',
  wanted: 5,
  eft: '',
  ...patch,
});

describe('trackingView', () => {
  const live = { startedAt: MIN, trackStatus: 'tracking' as const };

  it('is running while reads are fresh', () => {
    const op = opFixture({ ...live, attendance: attendance({ lastReadAt: 10 * MIN }) });
    expect(trackingView(op, 11 * MIN)).toBe('running');
  });

  it('is paused once reads stop arriving', () => {
    const op = opFixture({ ...live, attendance: attendance({ lastReadAt: 10 * MIN }) });
    expect(trackingView(op, 20 * MIN)).toBe('paused');
    expect(trackingView(opFixture(live), 20 * MIN)).toBe('paused');
  });

  it('tells a lost boss from a tab that never was boss', () => {
    expect(trackingView(opFixture({ startedAt: 1, trackStatus: 'not-boss' }), 2)).toBe('not-boss');
    expect(trackingView(opFixture({ startedAt: 1, trackStatus: 'not-boss', fleetId: 7 }), 2)).toBe(
      'boss-changed'
    );
  });

  it('tells a member who is tracking, and never that they should start', () => {
    const op = opFixture({ startedAt: MIN, attendance: attendance({ lastReadAt: 10 * MIN }) });
    expect(trackingView(op, 11 * MIN, false)).toBe('by-other');
    expect(trackingView(op, 30 * MIN, false)).toBe('live');
    expect(trackingView(opFixture({ startedAt: MIN }), 2 * MIN, false)).toBe('live');
  });

  it('tells a stopped tracker from one that never started', () => {
    const stopped = opFixture({ startedAt: MIN, attendance: attendance({ lastReadAt: 2 * MIN }) });
    expect(trackingView(stopped, 3 * MIN)).toBe('stopped');
    expect(trackingView(opFixture({ startedAt: MIN }), 3 * MIN)).toBe('off');
  });

  it('passes the other statuses through', () => {
    for (const status of ['off', 'unreachable', 'no-access'] as const) {
      expect(trackingView(opFixture({ startedAt: 1, trackStatus: status }), 2)).toBe(status);
    }
  });
});

describe('attendanceWindow', () => {
  it('runs from start to end, or to the latest read, or to now once reads stop', () => {
    const seen = attendance({ lastReadAt: 10 * MIN });
    expect(attendanceWindow(opFixture({ startedAt: MIN, endedAt: 30 * MIN }), 99 * MIN)).toEqual({
      from: MIN,
      to: 30 * MIN,
    });
    expect(
      attendanceWindow(
        opFixture({ startedAt: MIN, trackStatus: 'tracking', attendance: seen }),
        11 * MIN
      )
    ).toEqual({ from: MIN, to: 10 * MIN });
    expect(
      attendanceWindow(
        opFixture({ startedAt: MIN, trackStatus: 'tracking', attendance: seen }),
        20 * MIN
      )
    ).toEqual({ from: MIN, to: 20 * MIN });
  });
});

describe('attendanceRows', () => {
  it('reports time, last hull, walk-ins and who is in fleet now', () => {
    const op = opFixture({
      startedAt: 0,
      signUps: [signUpFixture(1)],
      attendance: attendance({
        lastReadAt: 20 * MIN,
        pilots: [
          { characterId: 1, spans: [span(0, 5), span(10, 20, 200)] },
          { characterId: 2, spans: [span(0, 5)] },
        ],
      }),
    });
    expect(attendanceRows(op)).toEqual([
      expect.objectContaining({
        characterId: 1,
        ms: 15 * MIN,
        shipTypeId: 200,
        walkIn: false,
        inFleet: true,
        firstSeenAt: 0,
      }),
      expect.objectContaining({ characterId: 2, ms: 5 * MIN, walkIn: true, inFleet: false }),
    ]);
  });
});

describe('a pilot who left', () => {
  it('carries the time they were last seen', () => {
    const op = opFixture({
      startedAt: 0,
      attendance: attendance({
        lastReadAt: 10 * MIN,
        pilots: [
          { characterId: 2, spans: [span(0, 4)] },
          { characterId: 3, spans: [span(0, 10)] },
        ],
      }),
    });
    expect(attendanceRows(op).map((row) => row.leftAt)).toEqual([4 * MIN, null]);
  });
});

describe('opRoster', () => {
  const op = opFixture({
    startedAt: 0,
    endedAt: 10 * MIN,
    pilotLimit: 3,
    signUps: [
      signUpFixture(1, { at: 1 }),
      signUpFixture(2, { at: 2 }),
      signUpFixture(3, { at: 3, answer: 'maybe' }),
      signUpFixture(4, { at: 4 }),
      signUpFixture(5, { at: 5 }),
    ],
    waiting: [signUpFixture(6)],
    attendance: attendance({
      lastReadAt: 10 * MIN,
      pilots: [
        { characterId: 1, spans: [span(0, 4, 200)] },
        { characterId: 7, spans: [span(0, 10)] },
      ],
    }),
  });
  const rows = new Map(opRoster(op).map((row) => [row.characterId, row]));

  it('gives every signed up, waitlisted and seen pilot one outcome', () => {
    expect([...rows].map(([id, row]) => [id, row.outcome])).toEqual([
      [1, 'attended'],
      [2, 'no-show'],
      [3, 'maybe'],
      [4, 'no-show'],
      [5, 'not-invited'],
      [6, 'not-invited'],
      [7, 'walk-in'],
    ]);
  });

  it('keeps the ship signed up apart from the ship flown, and when they left', () => {
    expect(rows.get(1)).toMatchObject({
      signedShipTypeId: 16227,
      flown: { shipTypeId: 200, ms: 4 * MIN, leftAt: 4 * MIN },
    });
    expect(rows.get(7)).toMatchObject({ name: null, signedShipTypeId: null });
    expect(rows.get(2)!.flown).toBeNull();
  });

  it('calls nobody a walk-in when the op took no sign-ups', () => {
    const open = opRoster({ ...op, takesSignUps: false, signUps: [], waiting: [] });
    expect(open.map((row) => row.outcome)).toEqual(['attended', 'attended']);
  });

  it('counts a pilot past the limit as a no show when the waitlist is off', () => {
    const off = opRoster({ ...op, hasWaitlist: false, waiting: [] });
    expect(off.find((row) => row.characterId === 5)!.outcome).toBe('no-show');
  });
});

describe('timelineSegments', () => {
  it('keeps tracking gaps apart from a pilot leaving', () => {
    const segments = timelineSegments(
      [span(0, 25), span(60, 100)],
      [{ from: 25 * MIN, to: 50 * MIN }],
      { from: 0, to: 100 * MIN }
    );
    expect(segments).toEqual([
      { kind: 'fleet', from: 0, width: 25 },
      { kind: 'gap', from: 25, width: 25 },
      { kind: 'fleet', from: 60, width: 40 },
    ]);
  });

  it('marks an open gap to the end of a stalled window', () => {
    const op = opFixture({
      startedAt: 0,
      trackStatus: 'tracking',
      attendance: attendance({ lastReadAt: 50 * MIN }),
    });
    const window = attendanceWindow(op, 100 * MIN);
    expect(timelineSegments([], [{ from: 50 * MIN, to: window.to }], window)).toEqual([
      { kind: 'gap', from: 50, width: 50 },
    ]);
  });

  it('draws nothing for an empty window', () => {
    expect(timelineSegments([span(0, 5)], [], { from: 0, to: 0 })).toEqual([]);
  });
});

describe('role and hull coverage', () => {
  const fits = [
    fit({ id: 'a', shipTypeId: 100, role: 'dps', wanted: 10 }),
    fit({ id: 'b', shipTypeId: 200, role: 'logistics', wanted: 2 }),
    fit({ id: 'c', shipTypeId: 300, role: 'dps', wanted: null }),
  ];

  it('counts coming sign-ups before the op starts', () => {
    const op = opFixture({
      fits,
      signUps: [
        signUpFixture(1, { shipTypeId: 100 }),
        signUpFixture(2, { role: 'logistics', shipTypeId: 200 }),
        signUpFixture(3, { answer: 'maybe' }),
      ],
    });
    expect(roleRows(op)).toEqual([
      { role: 'dps', have: 1, wanted: 10 },
      { role: 'logistics', have: 1, wanted: 2 },
    ]);
    expect(hullRows(op)).toEqual([
      { shipTypeId: 100, role: 'dps', have: 1, wanted: 10 },
      { shipTypeId: 200, role: 'logistics', have: 1, wanted: 2 },
      { shipTypeId: 300, role: 'dps', have: 0, wanted: null },
    ]);
  });

  it('counts pilots in fleet by hull while live, and everyone seen once done', () => {
    const seen = attendance({
      lastReadAt: 20 * MIN,
      pilots: [
        { characterId: 1, spans: [span(0, 20, 100)] },
        { characterId: 2, spans: [span(0, 5, 200)] },
      ],
    });
    expect(
      roleRows(opFixture({ fits, startedAt: 0, attendance: seen }), 20 * MIN).map((r) => r.have)
    ).toEqual([1, 0]);
    expect(
      roleRows(opFixture({ fits, startedAt: 0, endedAt: 20 * MIN, attendance: seen })).map(
        (r) => r.have
      )
    ).toEqual([1, 1]);
  });
});

describe('reportText', () => {
  it('lists the callouts, then each pilot by time in fleet', () => {
    const op = opFixture({
      name: 'Roam',
      startedAt: 0,
      endedAt: 74 * MIN,
      signUps: [signUpFixture(1), signUpFixture(3)],
      attendance: attendance({
        lastReadAt: 74 * MIN,
        pilots: [
          { characterId: 2, spans: [span(0, 18)] },
          { characterId: 1, spans: [span(0, 74)] },
        ],
      }),
    });
    const t = (key: string, opts?: Record<string, unknown>) =>
      `${key.split('.').at(-1)}${opts ? ` ${Object.values(opts).join('|')}` : ''}`;
    expect(
      reportText(op, {
        t,
        pilotName: (id) => `Pilot ${id}`,
        shipName: (id) => `Hull ${id}`,
        date: 'Today',
      })
    ).toBe(
      [
        'Roam',
        'Today',
        'pilots 2',
        'turnedOut 1|2',
        'walkIns 1',
        'noShows 1',
        'notInvited 0',
        'length 1h 14m',
        '',
        'line Pilot 1|Hull 100|1h 14m',
        'walkInLine Pilot 2|Hull 100|18m',
        'outcomeLine Pilot 3|no-show',
      ].join('\n')
    );
  });
});
