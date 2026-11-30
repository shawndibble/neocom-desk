import { Donut } from './Donut';
import { useMarkTip } from './useMarkTip';
import { toneColor } from './palette';
import { ringTip } from './tipContent';
import type { RingChartModel } from './types';

export function Ring({ model, size }: { model: RingChartModel; size: number }) {
  const { bind, tip } = useMarkTip();
  return (
    <div
      aria-hidden="true"
      {...bind('ring', ({ t, now }) => ringTip(model, toneColor(model.color), now, t))}
      className="flex items-center gap-3"
    >
      <Donut
        model={{
          kind: 'donut',
          parts: [{ key: 'done', label: '', value: model.fraction, color: model.color }],
          of: 1,
          centre: model.centre,
          centreNote: '',
          summary: model.summary,
        }}
        size={size}
        legend={false}
      />
      <ul className="grid min-w-0 gap-0.5 text-xs">
        {model.lines.map((line, i) => (
          <li key={line} className={i === 0 ? 'truncate text-text' : 'truncate text-text-dim'}>
            {line}
          </li>
        ))}
      </ul>
      {tip}
    </div>
  );
}
