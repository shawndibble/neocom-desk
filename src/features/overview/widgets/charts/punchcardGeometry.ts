export const PUNCHCARD_HOURS = 24;
export const MIN_DOT = 0.25;
export const WEEK_DAYS = 7;

export const weekdayOf = (ms: number): number => (new Date(ms).getUTCDay() + 6) % WEEK_DAYS;

export const punchcardMax = (values: readonly (readonly number[])[]): number =>
  Math.max(0, ...values.flat());

export const dotFraction = (value: number, max: number): number => {
  if (value <= 0 || max <= 0) return 0;
  return Math.max(MIN_DOT, Math.sqrt(Math.min(1, value / max)));
};
