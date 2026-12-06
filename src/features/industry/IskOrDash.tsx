import { IskAmount } from '@/components/ui';

export function IskOrDash({ value, decimals }: { value: number | null; decimals?: number }) {
  return value === null ? '—' : <IskAmount value={value} decimals={decimals} />;
}
