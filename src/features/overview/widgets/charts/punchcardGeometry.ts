export const PUNCHCARD_HOURS = 24;
export const MIN_DOT = 0.25;

export const punchcardMax = (values: readonly (readonly number[])[], max?: number): number => {
  const top = max ?? Math.max(0, ...values.flat());
  return top > 0 ? top : 0;
};

export const dotFraction = (value: number, max: number): number => {
  if (value <= 0 || max <= 0) return 0;
  return Math.max(MIN_DOT, Math.sqrt(Math.min(1, value / max)));
};
