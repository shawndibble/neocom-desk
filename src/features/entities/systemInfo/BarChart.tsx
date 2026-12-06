import { cx } from '@/lib/cx';

export function BarChart({
  counts,
  label,
  startLabel,
  endLabel,
  current = counts.length - 1,
}: {
  counts: readonly number[];
  label: string;
  startLabel: string;
  endLabel: string;
  current?: number;
}) {
  const peak = Math.max(...counts, 1);
  return (
    <div>
      <div role="img" aria-label={label} className="flex h-10 items-end gap-px">
        {counts.map((count, i) => (
          <div
            key={i}
            className={cx(
              'flex-1',
              count === 0 ? 'bg-line' : i === current ? 'bg-accent' : 'bg-accent-dim'
            )}
            style={{ height: count === 0 ? 2 : `${Math.max(6, (count / peak) * 100)}%` }}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[0.6875rem] text-text-dim" aria-hidden="true">
        <span>{startLabel}</span>
        <span>{endLabel}</span>
      </div>
    </div>
  );
}
