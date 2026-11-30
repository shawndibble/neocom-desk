import { describe, expect, it } from 'vitest';
import { shiftUtcDate } from '@/engine/localDay';
import { formatIsoMonth } from '@/lib/formatDateTick';
import { calendarFrame } from './calendarFrame';

const days = (from: string, count: number) =>
  Array.from({ length: count }, (_, i) => ({ day: shiftUtcDate(from, i), value: i }));

describe('calendarFrame', () => {
  it('lays weeks from Monday and labels Monday, Wednesday and Friday', () => {
    const frame = calendarFrame(days('2026-11-02', 14));
    expect(frame.weekStartsOn).toBe(1);
    expect(frame.weekdayLabels.map((label) => label.row)).toEqual([0, 2, 4]);
    expect(frame.days[0]).toMatchObject({ key: '2026-11-02', value: 0 });
    expect(new Date(frame.days[0]!.dayMs).getDay()).toBe(1);
  });

  it('labels a month where it starts, and the leading month only with room before the next', () => {
    const early = calendarFrame(days('2026-10-10', 40));
    expect(early.monthLabels.map((m) => m.label)).toEqual([
      formatIsoMonth('2026-10-10'),
      formatIsoMonth('2026-11-01'),
    ]);
    const late = calendarFrame(days('2026-10-25', 30));
    expect(late.monthLabels.map((m) => m.label)).toEqual([formatIsoMonth('2026-11-01')]);
  });
});
