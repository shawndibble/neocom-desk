import { KIND_TEXT } from '@/components/ui/kindTone';
import { cx } from '@/lib/cx';
import type { RingChartModel } from './types';

export function Ring({ model, size }: { model: RingChartModel; size: number }) {
  const dash = Math.min(100, Math.max(0, model.fraction * 100));
  return (
    <div aria-hidden="true" className="flex items-center gap-3">
      <div className="relative flex-none" style={{ width: size, height: size }}>
        <svg viewBox="0 0 42 42" width={size} height={size} className="block -rotate-90">
          <circle
            cx="21"
            cy="21"
            r="15.9155"
            fill="none"
            strokeWidth="5"
            stroke="var(--color-panel-2)"
          />
          {dash > 0 && (
            <circle
              cx="21"
              cy="21"
              r="15.9155"
              fill="none"
              strokeWidth="5"
              strokeLinecap="round"
              stroke="currentColor"
              className={KIND_TEXT[model.clock]}
              strokeDasharray={`${dash.toFixed(2)} ${(100 - dash).toFixed(2)}`}
            />
          )}
        </svg>
        <span className="absolute inset-0 grid place-items-center text-xs font-semibold tabular-nums">
          {model.centre}
        </span>
      </div>
      <ul className="grid min-w-0 gap-0.5 text-xs">
        {model.lines.map((line, i) => (
          <li key={line} className={cx('truncate', i === 0 ? 'text-text' : 'text-text-dim')}>
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}
