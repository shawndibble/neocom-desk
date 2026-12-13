import { describe, expect, it } from 'vitest';
import {
  applyReading,
  EMPTY_ATTENDANCE,
  expiredOpIds,
  inFleetNow,
  MAX_READ_GAP_MS,
  pilotMs,
  type FleetReading,
} from './attendance';

const MIN = 60_000;
const START = 1_000 * MIN;

const member = (characterId: number, extra: Partial<FleetReading> = {}): FleetReading => ({
  characterId,
  shipTypeId: 16227,
  systemId: 30004759,
  joinedAt: START - 30 * MIN,
  ...extra,
});

const at = (minute: number) => START + minute * MIN;

describe('applyReading', () => {
  it('never credits time before tracking started', () => {
    const next = applyReading(EMPTY_ATTENDANCE, [member(1)], at(0), START);
    expect(next.pilots[0]!.spans).toEqual([
      { from: at(0), to: at(0), shipTypeId: 16227, systemId: 30004759 },
    ]);
  });

  it('extends a pilot seen at consecutive reads', () => {
    let a = applyReading(EMPTY_ATTENDANCE, [member(1)], at(0), START);
    a = applyReading(a, [member(1)], at(1), START);
    a = applyReading(a, [member(1)], at(2), START);
    expect(a.pilots[0]!.spans).toHaveLength(1);
    expect(pilotMs(a.pilots[0]!)).toBe(2 * MIN);
  });

  it('starts a late joiner at their join time, not before the previous read', () => {
    let a = applyReading(EMPTY_ATTENDANCE, [member(1)], at(0), START);
    a = applyReading(a, [member(1), member(2, { joinedAt: at(0.5) })], at(1), START);
    a = applyReading(a, [member(1), member(2), member(3, { joinedAt: at(-9) })], at(2), START);
    expect(a.pilots[1]!.spans[0]!.from).toBe(at(0.5));
    expect(a.pilots[2]!.spans[0]!.from).toBe(at(1));
  });

  it('closes a pilot who left and opens a new span on return', () => {
    let a = applyReading(EMPTY_ATTENDANCE, [member(1)], at(0), START);
    a = applyReading(a, [member(1)], at(1), START);
    a = applyReading(a, [], at(2), START);
    expect(inFleetNow(a)).toEqual([]);
    a = applyReading(a, [member(1, { joinedAt: at(3) })], at(3), START);
    expect(a.pilots[0]!.spans).toHaveLength(2);
    expect(pilotMs(a.pilots[0]!)).toBe(1 * MIN);
    expect(inFleetNow(a)).toEqual([1]);
  });

  it('splits a span when the ship changes, without losing time', () => {
    let a = applyReading(EMPTY_ATTENDANCE, [member(1)], at(0), START);
    a = applyReading(a, [member(1, { shipTypeId: 11985 })], at(1), START);
    expect(a.pilots[0]!.spans.map((s) => s.shipTypeId)).toEqual([16227, 11985]);
    expect(pilotMs(a.pilots[0]!)).toBe(1 * MIN);
  });

  it('records a gap and credits nothing across it', () => {
    let a = applyReading(EMPTY_ATTENDANCE, [member(1)], at(0), START);
    const later = at(0) + MAX_READ_GAP_MS + MIN;
    a = applyReading(a, [member(1)], later, START);
    expect(a.gaps).toEqual([{ from: at(0), to: later }]);
    expect(pilotMs(a.pilots[0]!)).toBe(0);
    expect(a.pilots[0]!.spans).toHaveLength(2);
  });

  it('keeps one span across jumps, remembering the latest system', () => {
    let a = applyReading(EMPTY_ATTENDANCE, [member(1)], at(0), START);
    a = applyReading(a, [member(1, { systemId: 30000001 })], at(1), START);
    a = applyReading(a, [member(1, { systemId: 30000002 })], at(2), START);
    expect(a.pilots[0]!.spans).toEqual([
      { from: at(0), to: at(2), shipTypeId: 16227, systemId: 30000002 },
    ]);
  });

  it('records a gap when the first read comes long after tracking started', () => {
    const first = START + MAX_READ_GAP_MS + MIN;
    const a = applyReading(EMPTY_ATTENDANCE, [member(1)], first, START);
    expect(a.gaps).toEqual([{ from: START, to: first }]);
    expect(pilotMs(a.pilots[0]!)).toBe(0);
  });
});

describe('expiredOpIds', () => {
  it('expires ops that ended more than a year ago, never a running one', () => {
    const now = at(0);
    const year = 365 * 24 * 60 * MIN;
    expect(
      expiredOpIds(
        [
          { id: 'old', endedAt: now - year - MIN },
          { id: 'recent', endedAt: now - MIN },
          { id: 'live', endedAt: null },
        ],
        now
      )
    ).toEqual(['old']);
  });
});
