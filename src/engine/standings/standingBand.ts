export type StandingBand = 'red' | 'orange' | 'neutral' | 'blue';

export function standingBand(value: number): StandingBand {
  if (value <= -7.5) return 'red';
  if (value < 0) return 'orange';
  if (value < 2.5) return 'neutral';
  return 'blue';
}
