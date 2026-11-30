import { stackPercents } from './geometry';
import { CHART_COLOR } from './palette';
import { partTip } from './tipContent';
import { useMarkTip } from './useMarkTip';
import type { StackChartModel, StackPart } from './types';

export function StackBar({ model }: { model: StackChartModel }) {
  const { bind, tip } = useMarkTip();
  const percents = stackPercents(model.parts.map((part) => part.value));
  const whole = model.parts.reduce((sum, part) => sum + Math.max(0, part.value), 0);
  const tipOf = (part: StackPart) =>
    bind(part.key, ({ t }) => partTip(part, whole, CHART_COLOR[part.color], t));
  return (
    <div aria-hidden="true" className="grid gap-1.5">
      <div className="flex h-3.5 gap-px overflow-hidden rounded-[1px]">
        {model.parts.map((part, i) => (
          <i
            key={part.key}
            {...tipOf(part)}
            className="block h-full"
            style={{
              width: `${percents[i]!.toFixed(1)}%`,
              backgroundColor: CHART_COLOR[part.color],
            }}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-text-dim">
        {model.parts
          .filter((part) => !part.unlabelled)
          .map((part) => (
            <li key={part.key} {...tipOf(part)} className="flex items-center gap-1.5">
              <i
                className="inline-block size-2 flex-none rounded-[1px]"
                style={{ backgroundColor: CHART_COLOR[part.color] }}
              />
              <span>
                {part.label} <span className="tabular-nums">{part.text}</span>
              </span>
            </li>
          ))}
      </ul>
      {tip}
    </div>
  );
}
