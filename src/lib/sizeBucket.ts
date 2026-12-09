export type SizeBucket = '0' | '1' | '2-3' | '4-6' | '7-20' | '21+';

export function sizeBucket(count: number): SizeBucket {
  if (count <= 0) return '0';
  if (count === 1) return '1';
  if (count <= 3) return '2-3';
  if (count <= 6) return '4-6';
  if (count <= 20) return '7-20';
  return '21+';
}
