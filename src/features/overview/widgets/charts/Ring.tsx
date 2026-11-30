import { useTranslation } from 'react-i18next';
import { Donut } from './Donut';
import { MarkTip } from './MarkTip';
import { useMarkTip } from './useMarkTip';
import { toneColor } from './palette';
import { ringTip } from './tipContent';
import type { RingChartModel } from './types';

export function Ring({ model, size }: { model: RingChartModel; size: number }) {
  const { t } = useTranslation();
  const { active, bind, close } = useMarkTip();
  return (
    <div aria-hidden="true" {...bind('ring')} className="relative flex items-center gap-3">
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
      {active === 'ring' && (
        <MarkTip tip={ringTip(model, toneColor(model.color), t)} onClose={close} />
      )}
    </div>
  );
}
