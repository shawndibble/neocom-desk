import { HOUR_MS } from '@/lib/age';
import { describe, expect, it } from 'vitest';
import {
  LEDGER_GRACE_MS,
  connectionWindow,
  isConnectionLive,
  parseSurveyConnections,
  planSurveyAutoAssign,
  planSurveyRelabels,
  structureFromLocation,
  updateSurveyConnection,
  type SurveyConnection,
} from './surveyConnection';
import type { MiningLedgerEntry } from './types';

const NOON = Date.UTC(2026, 9, 21, 12);
const SYSTEM = 30000142;
const OTHER_SYSTEM = 30002187;
const BITUMENS = 45492;
const COBALTITE = 45494;
const ZEOLITES = 45490;

function connection(overrides: Partial<SurveyConnection> = {}): SurveyConnection {
  return {
    surveyId: 'abc123',
    characterId: 1,
    payeeId: 'p1',
    payeeName: 'Moon Corp',
    taxPct: 10,
    systemId: SYSTEM,
    typeIds: [BITUMENS, COBALTITE],
    fromDate: '2026-10-21',
    untilMs: NOON + 2 * HOUR_MS,
    expiresAt: NOON + 7 * 24 * HOUR_MS,
    connectedAt: NOON - HOUR_MS,
    ...overrides,
  };
}

function entry(
  oreLines: MiningLedgerEntry['oreLines'],
  overrides: Partial<MiningLedgerEntry> = {}
) {
  return {
    characterId: 1,
    date: '2026-10-21',
    solarSystemId: SYSTEM,
    oreLines,
    ...overrides,
  };
}

function assignment(
  oreLines: MiningLedgerEntry['oreLines'],
  overrides: Partial<Parameters<typeof planSurveyAutoAssign>[1][number]> = {}
) {
  return {
    id: 'a1',
    characterId: 1,
    date: '2026-10-21',
    solarSystemId: SYSTEM,
    oreLines,
    payeeId: 'p1',
    taxPct: 10,
    status: 'outstanding',
    ...overrides,
  };
}

describe('connectionWindow', () => {
  it('runs from the first scan’s UTC date until the ETA', () => {
    expect(
      connectionWindow(
        {
          firstAt: Date.UTC(2026, 9, 20, 23, 30),
          etaAt: NOON,
          finished: false,
          finishedAt: null,
          lastAt: NOON - HOUR_MS,
          expiresAt: NOON + 24 * HOUR_MS,
        },
        NOON
      )
    ).toEqual({ fromDate: '2026-10-20', untilMs: NOON });
  });

  it('ends when the field was found empty', () => {
    expect(
      connectionWindow(
        {
          firstAt: NOON - 3 * HOUR_MS,
          etaAt: null,
          finished: true,
          finishedAt: NOON,
          lastAt: NOON,
          expiresAt: NOON + 24 * HOUR_MS,
        },
        NOON
      ).untilMs
    ).toBe(NOON);
  });

  it('runs 12 hours from connecting while there is no ETA yet (one scan, no pace)', () => {
    expect(
      connectionWindow(
        {
          firstAt: NOON,
          etaAt: null,
          finished: false,
          finishedAt: null,
          lastAt: NOON,
          expiresAt: NOON + 48 * HOUR_MS,
        },
        NOON + HOUR_MS
      ).untilMs
    ).toBe(NOON + 13 * HOUR_MS);
  });

  it('never runs a no-ETA window past the survey’s expiry', () => {
    expect(
      connectionWindow(
        {
          firstAt: NOON,
          etaAt: null,
          finished: false,
          finishedAt: null,
          lastAt: NOON,
          expiresAt: NOON + 6 * HOUR_MS,
        },
        NOON
      ).untilMs
    ).toBe(NOON + 6 * HOUR_MS);
  });

  it('never runs past the survey’s expiry', () => {
    expect(
      connectionWindow(
        {
          firstAt: NOON,
          etaAt: NOON + 48 * HOUR_MS,
          finished: false,
          finishedAt: null,
          lastAt: NOON,
          expiresAt: NOON + 24 * HOUR_MS,
        },
        NOON
      ).untilMs
    ).toBe(NOON + 24 * HOUR_MS);
  });
});

describe('isConnectionLive', () => {
  it('stays live a grace period past the ETA, for the ledger’s lag', () => {
    const c = connection({ untilMs: NOON });
    expect(isConnectionLive(c, NOON + LEDGER_GRACE_MS)).toBe(true);
    expect(isConnectionLive(c, NOON + LEDGER_GRACE_MS + 1)).toBe(false);
  });
});

describe('updateSurveyConnection', () => {
  it('replaces the same survey for the same character and drops ones no longer live', () => {
    const stale = connection({ surveyId: 'old', untilMs: NOON - 5 * HOUR_MS });
    const other = connection({ surveyId: 'other' });
    const first = connection({ taxPct: 5 });
    const next = connection({ taxPct: 10 });
    expect(updateSurveyConnection([stale, other, first], next, NOON)).toEqual([other, next]);
  });

  it('adds nothing once the connection was stopped or replaced', () => {
    const other = connection({ surveyId: 'other' });
    expect(updateSurveyConnection([other], connection(), NOON)).toEqual([other]);
  });
});

describe('parseSurveyConnections', () => {
  it('keeps well-formed connections and drops the rest', () => {
    const good = connection();
    expect(parseSurveyConnections([good, { surveyId: 'x' }, null, 'junk'])).toEqual([good]);
    expect(parseSurveyConnections('nope')).toBeNull();
  });
});

describe('structureFromLocation', () => {
  it("takes the structure after the system in a station's name", () => {
    expect(structureFromLocation("Ainsan - Mav's Watering Hole")).toBe("Mav's Watering Hole");
  });

  it('keeps a structure name that has its own dash', () => {
    expect(structureFromLocation('Ainsan - Moon - Mining Outpost')).toBe('Moon - Mining Outpost');
  });

  it('has none for a bare system or a blank name', () => {
    expect(structureFromLocation('Ainsan')).toBeUndefined();
    expect(structureFromLocation('  ')).toBeUndefined();
    expect(structureFromLocation(undefined)).toBeUndefined();
    expect(structureFromLocation('Ainsan - ')).toBeUndefined();
  });
});

describe('planSurveyAutoAssign', () => {
  it("hands the connection's structure on as each slice's label", () => {
    const slices = planSurveyAutoAssign(
      [entry([{ typeId: BITUMENS, quantity: 100 }])],
      [],
      [connection({ structureLabel: "Mav's Watering Hole" })],
      NOON
    );
    expect(slices.map((s) => s.label)).toEqual(["Mav's Watering Hole"]);
  });

  it('assigns already-mined, unassigned ore of the survey’s ore types', () => {
    const e = entry([
      { typeId: BITUMENS, quantity: 1000 },
      { typeId: COBALTITE, quantity: 500 },
    ]);
    expect(planSurveyAutoAssign([e], [], [connection()], NOON)).toEqual([
      {
        connection: connection(),
        characterId: 1,
        date: '2026-10-21',
        solarSystemId: SYSTEM,
        oreLines: [
          { typeId: BITUMENS, quantity: 1000 },
          { typeId: COBALTITE, quantity: 500 },
        ],
        entryOreLines: e.oreLines,
        takeovers: [],
      },
    ]);
  });

  it('assigns only the ore no Assignment holds yet', () => {
    const e = entry([{ typeId: BITUMENS, quantity: 1500 }]);
    const held = assignment([{ typeId: BITUMENS, quantity: 1000 }], {
      payeeId: 'someone-else',
    });
    expect(planSurveyAutoAssign([e], [held], [connection()], NOON)[0]?.oreLines).toEqual([
      { typeId: BITUMENS, quantity: 500 },
    ]);
  });

  it('leaves growth to an unpaid Assignment already billing this Payee at this rate', () => {
    const e = entry([{ typeId: BITUMENS, quantity: 1500 }]);
    const held = assignment([{ typeId: BITUMENS, quantity: 1000 }]);
    expect(planSurveyAutoAssign([e], [held], [connection()], NOON)).toEqual([]);
  });

  it('still assigns new ore when the one billing this Payee is paid', () => {
    const e = entry([{ typeId: BITUMENS, quantity: 1500 }]);
    const held = assignment([{ typeId: BITUMENS, quantity: 1000 }], { status: 'paid' });
    expect(planSurveyAutoAssign([e], [held], [connection()], NOON)).toHaveLength(1);
  });

  it('respects an entry the pilot dismissed', () => {
    const e = entry([{ typeId: BITUMENS, quantity: 1500 }]);
    const held = assignment([{ typeId: BITUMENS, quantity: 1000 }], {
      status: 'dismissed',
      payeeId: undefined,
      taxPct: 0,
    });
    expect(planSurveyAutoAssign([e], [held], [connection()], NOON)).toEqual([]);
  });

  it('skips other systems, characters, days before the survey and days after it', () => {
    const lines = [{ typeId: BITUMENS, quantity: 1000 }];
    const entries = [
      entry(lines, { solarSystemId: OTHER_SYSTEM }),
      entry(lines, { characterId: 2 }),
      entry(lines, { date: '2026-10-20' }),
      entry(lines, { date: '2026-10-22' }),
    ];
    expect(planSurveyAutoAssign(entries, [], [connection()], NOON)).toEqual([]);
  });

  it('does nothing once the connection is past its ETA and grace', () => {
    const e = entry([{ typeId: BITUMENS, quantity: 1000 }]);
    const c = connection({ untilMs: NOON - LEDGER_GRACE_MS - 1 });
    expect(planSurveyAutoAssign([e], [], [c], NOON)).toEqual([]);
  });

  it('does nothing without a system to match', () => {
    const e = entry([{ typeId: BITUMENS, quantity: 1000 }]);
    expect(planSurveyAutoAssign([e], [], [connection({ systemId: null })], NOON)).toEqual([]);
  });

  it('never guesses: another moon’s ore no connection covers leaves the entry alone', () => {
    const e = entry([
      { typeId: BITUMENS, quantity: 1000 },
      { typeId: ZEOLITES, quantity: 800 },
    ]);
    expect(planSurveyAutoAssign([e], [], [connection()], NOON)).toEqual([]);
  });

  it('splits one entry between two connected moons with different ores', () => {
    const e = entry([
      { typeId: BITUMENS, quantity: 1000 },
      { typeId: ZEOLITES, quantity: 800 },
    ]);
    const moonB = connection({ surveyId: 'b', payeeId: 'p2', typeIds: [ZEOLITES] });
    const plan = planSurveyAutoAssign([e], [], [connection(), moonB], NOON);
    expect(plan.map((s) => [s.connection.payeeId, s.oreLines])).toEqual([
      ['p1', [{ typeId: BITUMENS, quantity: 1000 }]],
      ['p2', [{ typeId: ZEOLITES, quantity: 800 }]],
    ]);
  });

  it('gives shared ore to the moon still being mined over one in its grace period', () => {
    const e = entry([{ typeId: BITUMENS, quantity: 1000 }]);
    const done = connection({ untilMs: NOON - HOUR_MS / 2 });
    const mining = connection({ surveyId: 'b', payeeId: 'p2', untilMs: NOON + HOUR_MS });
    expect(planSurveyAutoAssign([e], [], [done, mining], NOON)[0]?.connection.payeeId).toBe('p2');
  });

  it('never guesses between two moons both being mined with the same ore', () => {
    const e = entry([{ typeId: BITUMENS, quantity: 1000 }]);
    const b = connection({ surveyId: 'b', payeeId: 'p2' });
    expect(planSurveyAutoAssign([e], [], [connection(), b], NOON)).toEqual([]);
  });
});

describe('planSurveyAutoAssign over a Default Systems Assignment', () => {
  const byDefault = (oreLines: MiningLedgerEntry['oreLines'], overrides = {}) =>
    assignment(oreLines, { id: 'd1', payeeId: 'default-payee', override: false, ...overrides });

  it('takes over ore a default assigned, as if it were unassigned', () => {
    const e = entry([{ typeId: BITUMENS, quantity: 1000 }]);
    const plan = planSurveyAutoAssign(
      [e],
      [byDefault([{ typeId: BITUMENS, quantity: 1000 }])],
      [connection()],
      NOON
    );
    expect(plan).toHaveLength(1);
    expect(plan[0].oreLines).toEqual([{ typeId: BITUMENS, quantity: 1000 }]);
    expect(plan[0].takeovers).toEqual([{ assignmentId: 'd1', typeIds: [BITUMENS] }]);
  });

  it('takes only the survey’s own ore types and leaves the rest with the default', () => {
    const e = entry([
      { typeId: BITUMENS, quantity: 1000 },
      { typeId: ZEOLITES, quantity: 800 },
    ]);
    const held = byDefault([
      { typeId: BITUMENS, quantity: 1000 },
      { typeId: ZEOLITES, quantity: 800 },
    ]);
    const plan = planSurveyAutoAssign([e], [held], [connection()], NOON);
    expect(plan.map((s) => s.oreLines)).toEqual([[{ typeId: BITUMENS, quantity: 1000 }]]);
    expect(plan[0].takeovers).toEqual([{ assignmentId: 'd1', typeIds: [BITUMENS] }]);
  });

  it('takes over even when the default bills the same Payee at the same rate', () => {
    const e = entry([{ typeId: BITUMENS, quantity: 1000 }]);
    const held = byDefault([{ typeId: BITUMENS, quantity: 1000 }], { payeeId: 'p1', taxPct: 10 });
    expect(planSurveyAutoAssign([e], [held], [connection()], NOON)).toHaveLength(1);
  });

  it('never takes a paid one', () => {
    const e = entry([{ typeId: BITUMENS, quantity: 1000 }]);
    const held = byDefault([{ typeId: BITUMENS, quantity: 1000 }], { status: 'paid' });
    expect(planSurveyAutoAssign([e], [held], [connection()], NOON)).toEqual([]);
  });

  it('never takes an Assignment the pilot made or changed', () => {
    const e = entry([{ typeId: BITUMENS, quantity: 1000 }]);
    const mine = byDefault([{ typeId: BITUMENS, quantity: 1000 }], { override: undefined });
    expect(planSurveyAutoAssign([e], [mine], [connection()], NOON)).toEqual([]);
  });

  it('takes the whole day’s ore, including ore mined before the survey started', () => {
    const e = entry([{ typeId: BITUMENS, quantity: 1500 }]);
    const held = byDefault([{ typeId: BITUMENS, quantity: 1000 }]);
    const plan = planSurveyAutoAssign([e], [held], [connection()], NOON);
    expect(plan[0].oreLines).toEqual([{ typeId: BITUMENS, quantity: 1500 }]);
  });

  it('adds no takeover to a slice that held nothing', () => {
    const e = entry([{ typeId: BITUMENS, quantity: 1000 }]);
    expect(planSurveyAutoAssign([e], [], [connection()], NOON)[0].takeovers).toEqual([]);
  });
});

describe('planSurveyRelabels', () => {
  const at = connection({ structureLabel: 'Coesite Collector' });
  const e = entry([{ typeId: BITUMENS, quantity: 1500 }]);

  it("names the survey's refinery on an unlabelled Assignment already billing its ore", () => {
    const held = assignment([{ typeId: BITUMENS, quantity: 1500 }], { payeeId: 'corp' });
    expect(planSurveyRelabels([e], [held], [at], NOON)).toEqual([
      { assignmentId: 'a1', label: 'Coesite Collector' },
    ]);
  });

  it('keeps a label the Assignment already has', () => {
    const held = assignment([{ typeId: BITUMENS, quantity: 1500 }], { label: 'Mine' });
    expect(planSurveyRelabels([e], [held], [at], NOON)).toEqual([]);
  });

  it('leaves paid, dismissed and Default-System Assignments alone', () => {
    const lines = [{ typeId: BITUMENS, quantity: 1500 }];
    for (const over of [{ status: 'paid' }, { status: 'dismissed' }, { override: false }]) {
      expect(planSurveyRelabels([e], [assignment(lines, over)], [at], NOON)).toEqual([]);
    }
  });

  it('names nothing without a survey refinery, for other ore, or when two surveys claim it', () => {
    const held = assignment([{ typeId: BITUMENS, quantity: 1500 }]);
    const other = assignment([{ typeId: ZEOLITES, quantity: 1500 }]);
    const twin = connection({ surveyId: 'b', structureLabel: 'Other' });
    expect(planSurveyRelabels([e], [held], [connection()], NOON)).toEqual([]);
    expect(planSurveyRelabels([e], [other], [at], NOON)).toEqual([]);
    expect(planSurveyRelabels([e], [held], [at, twin], NOON)).toEqual([]);
  });

  it('names nothing when the Assignment holds ore the survey does not claim', () => {
    const mixed = assignment([
      { typeId: BITUMENS, quantity: 1500 },
      { typeId: ZEOLITES, quantity: 500 },
    ]);
    const both = entry([
      { typeId: BITUMENS, quantity: 1500 },
      { typeId: ZEOLITES, quantity: 500 },
    ]);
    expect(planSurveyRelabels([both], [mixed], [at], NOON)).toEqual([]);
  });
});
