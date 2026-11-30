import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { securityStatusColor } from '@/engine/securityStatus';
import { cx } from '@/lib/cx';
import { scalePx } from '@/lib/fontScale';
import { useElementWidth } from '@/lib/useElementWidth';
import { ChartHover } from './ChartHover';
import { routeTips } from './tipContent';
import {
  ANGLE_DEG,
  ANGLED_MAX_PX,
  ANGLED_TOP_PX,
  killFractions,
  pipLayout,
  routeChartLayout,
  type PipLayout,
  type RouteChartLayout,
} from './routeGeometry';
import type { RouteChartModel, RouteSystem } from './types';

const FALLBACK_WIDTH_PX = 300;
const KILL_BAR_MAX_REM = 0.375;
const MIN_KILL_PERCENT = 8;

const slot = (index: number, count: number, layout: PipLayout): CSSProperties => ({
  left: `${(index / count) * 100}%`,
  width: `calc(${100 / count}% - ${layout.gapPx}px)`,
});

const pipColor = (system: RouteSystem) =>
  system.security === null ? undefined : securityStatusColor(system.security);

function Labels({ model, layout }: { model: RouteChartModel; layout: RouteChartLayout }) {
  const { orientation, labels, widthPx, heightPx } = layout;
  const last = model.systems.length - 1;
  const percent = (px: number) => `${(px / widthPx) * 100}%`;
  const tone = (index: number) => (model.systems[index]?.flag ? 'text-warning' : 'text-text-dim');
  if (orientation === 'angled') {
    return (
      <div data-orientation="angled" className="relative" style={{ height: heightPx }}>
        {labels.map((label) => (
          <span
            key={label.index}
            data-label={label.index}
            className={cx('absolute truncate leading-4 whitespace-nowrap', tone(label.index))}
            style={{
              left: percent(label.leftPx + label.widthPx / 2),
              top: scalePx(ANGLED_TOP_PX),
              maxWidth: scalePx(ANGLED_MAX_PX),
              transformOrigin: 'left top',
              transform: `rotate(${ANGLE_DEG}deg)`,
            }}
          >
            {model.systems[label.index]?.name}
          </span>
        ))}
      </div>
    );
  }
  return (
    <div data-orientation="across" className="relative" style={{ height: heightPx }}>
      {labels.map((label) => (
        <span
          key={label.index}
          data-label={label.index}
          className={cx(
            'absolute top-0.5 truncate leading-none',
            label.index === 0 ? 'text-left' : label.index === last ? 'text-right' : 'text-center',
            tone(label.index)
          )}
          style={{ left: percent(label.leftPx), width: percent(label.widthPx) }}
        >
          {model.systems[label.index]?.name}
        </span>
      ))}
    </div>
  );
}

export function RouteChart({ model }: { model: RouteChartModel }) {
  const [ref, measured] = useElementWidth();
  const outerPx = measured > 0 ? measured : FALLBACK_WIDTH_PX;
  const labelLayout = routeChartLayout(model, outerPx);
  const count = model.systems.length;
  const layout = pipLayout(count, labelLayout.widthPx);
  const kills = killFractions(model.systems);
  const flagged = model.systems.some((system) => system.flag !== undefined);
  const { t } = useTranslation();
  return (
    <div ref={ref} aria-hidden="true" className="min-w-0 text-xs">
      <ChartHover
        tips={routeTips(model, t)}
        layout="columns"
        style={{ marginRight: labelLayout.reservePx }}
      >
        {model.showKills && (
          <>
            {model.killsLabel && (
              <span className="block truncate leading-none text-text-dim">{model.killsLabel}</span>
            )}
            <div className="relative mt-0.5 h-5">
              {model.systems.map((system, index) =>
                kills[index] > 0 ? (
                  <span
                    key={system.key}
                    className="absolute bottom-0 flex h-full items-end justify-center"
                    style={slot(index, count, layout)}
                  >
                    <i
                      data-kill={system.kills}
                      className="block w-full rounded-t-[1px] bg-danger"
                      style={{
                        maxWidth: `${KILL_BAR_MAX_REM}rem`,
                        height: `${Math.max(MIN_KILL_PERCENT, kills[index] * 100)}%`,
                      }}
                    />
                  </span>
                ) : null
              )}
            </div>
          </>
        )}
        {flagged && (
          <div className="relative mt-0.5 h-1.5">
            {model.systems.map((system, index) =>
              system.flag !== undefined ? (
                <span
                  key={system.key}
                  className="absolute inset-y-0 flex justify-center"
                  style={slot(index, count, layout)}
                >
                  <i
                    data-flag={system.flag}
                    className="block size-0 border-x-[0.25rem] border-t-[0.375rem] border-x-transparent border-t-warning"
                  />
                </span>
              ) : null
            )}
          </div>
        )}
        <div
          data-continuous={layout.continuous || undefined}
          className={cx(
            'relative mt-0.5 h-2.5',
            layout.continuous && 'overflow-hidden rounded-[2px]'
          )}
        >
          {model.systems.map((system, index) => (
            <i
              key={system.key}
              data-pip={index}
              className={cx(
                'absolute inset-y-0 block',
                system.security === null && 'bg-line',
                !layout.continuous && (layout.pitchPx >= 6 ? 'rounded-[2px]' : 'rounded-[1px]')
              )}
              style={{ ...slot(index, count, layout), backgroundColor: pipColor(system) }}
            />
          ))}
        </div>
        <Labels model={model} layout={labelLayout} />
      </ChartHover>
    </div>
  );
}
