export const DAY_HOURS = 24;

export interface RotatedHours {
  counts: number[];
  startMinute: number;
}

export interface PlayHours {
  start: number;
  end: number;
}

export function wrapHour(hour: number): number {
  return ((hour % DAY_HOURS) + DAY_HOURS) % DAY_HOURS;
}

export function hourShift(offsetMinutes: number): number {
  return Math.floor(offsetMinutes / 60);
}

export function rotateHours(utcCounts: readonly number[], offsetMinutes: number): RotatedHours {
  const shift = hourShift(offsetMinutes);
  const counts = Array<number>(DAY_HOURS).fill(0);
  utcCounts.forEach((count, utcHour) => {
    counts[wrapHour(utcHour + shift)] = count;
  });
  return { counts, startMinute: offsetMinutes - shift * 60 };
}

export function hoursInRange({ start, end }: PlayHours): Set<number> {
  const hours = new Set<number>();
  for (let hour = start; hour !== end; hour = wrapHour(hour + 1)) hours.add(hour);
  return hours;
}

export function shareInHours(
  counts: readonly number[],
  hours: ReadonlySet<number>
): { inRange: number; total: number; share: number } {
  let total = 0;
  let inRange = 0;
  counts.forEach((count, hour) => {
    total += count;
    if (hours.has(hour)) inRange += count;
  });
  return { inRange, total, share: total === 0 ? 0 : Math.round((inRange / total) * 100) };
}

export function peakHour(counts: readonly number[]): number {
  return counts.indexOf(Math.max(...counts));
}
