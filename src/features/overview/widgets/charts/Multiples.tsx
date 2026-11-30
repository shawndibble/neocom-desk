import { BulletTrack } from './Bullet';
import { MarkTip } from './MarkTip';
import { useMarkTip } from './useMarkTip';
import { toneColor } from './palette';
import { richRowTip } from './tipContent';
import type { MultiplesChartModel } from './types';

export function Multiples({ model }: { model: MultiplesChartModel }) {
  const { active, bind, close } = useMarkTip();
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-[repeat(auto-fill,minmax(min(11rem,100%),1fr))] gap-2 text-xs"
    >
      {model.panels.map((panel) => (
        <div
          key={panel.key}
          data-panel={panel.key}
          className="grid min-w-0 content-start gap-1.5 rounded-xs border border-line px-2 py-1.5"
        >
          <span className="truncate font-medium text-text">{panel.title}</span>
          {panel.rows.map((row) => (
            <div
              key={row.key}
              {...bind(`${panel.key}:${row.key}`)}
              data-row={row.key}
              className="relative grid gap-0.5"
            >
              <div className="flex items-baseline justify-between gap-2 text-[0.6875rem]">
                <span className="min-w-0 truncate text-text-dim">{row.label}</span>
                <span className="shrink-0 tabular-nums text-text">{row.text}</span>
              </div>
              <BulletTrack row={row} />
              {active === `${panel.key}:${row.key}` && (
                <MarkTip tip={richRowTip(row, toneColor(row.color), panel.title)} onClose={close} />
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
