import type { CSSProperties } from 'react';
import { securityStatusColor } from '@/engine/securityStatus';
import { chartLabelWidthPx } from '@/lib/chartLabelFit';
import { cx } from '@/lib/cx';
import { scalePx } from '@/lib/fontScale';
import { useElementWidth } from '@/lib/useElementWidth';
import {
  ANGLE_DEG,
  killFractions,
  pipLayout,
  routeLabels,
  type PipLayout,
  type RouteLabelLayout,
} from './routeGeometry';
import type { RouteChartModel, RouteSystem } from './types';

const FALLBACK_WIDTH_PX = 300;
const ANGLED_MAX_PX = 120;
const KILL_BAR_MAX_REM = 0.375;
const MIN_KILL_PERCENT = 8;

const slot = (index: number, count: number, layout: PipLayout): CSSProperties => ({
  left: `${(index / count) * 100}%`,
  width: `calc(${100 / count}% - ${layout.gapPx}px)`,
});

const pipColor = (system: RouteSystem) =>
  system.security === null ? undefined : securityStatusColor(system.security);

const ANGLE_RAD = (ANGLE_DEG * Math.PI) / 180;
const ANGLED_GAP_REM = 0.375;
const XS_OVER_LABEL = 12 / 11;

const angledReach = (names: readonly string[]) =>
  Math.min(
    scalePx(ANGLED_MAX_PX),
    Math.max(0, ...names.map((name) => chartLabelWidthPx(name) * XS_OVER_LABEL))
  );

function Labels({
  model,
  widthPx,
  layout,
}: {
  model: RouteChartModel;
  widthPx: number;
  layout: RouteLabelLayout;
}) {
  const { orientation, labels } = layout;
  const last = model.systems.length - 1;
  const percent = (px: number) => `${(px / widthPx) * 100}%`;
  if (orientation === 'angled') {
    const reach = angledReach(labels.map((label) => model.systems[label.index]?.name ?? ''));
    return (
      <div
        data-orientation="angled"
        className="relative"
        style={{
          height: `calc(${reach * Math.sin(ANGLE_RAD)}px + ${ANGLED_GAP_REM + 0.75}rem)`,
        }}
      >
        {labels.map((label) => {
          const system = model.systems[label.index];
          return (
            <span
              key={label.index}
              data-label={label.index}
              className={cx(
                'absolute truncate text-xs leading-4 whitespace-nowrap',
                system?.flag ? 'text-warning' : 'text-text-dim'
              )}
              style={{
                left: percent(label.leftPx + label.widthPx / 2),
                top: `${ANGLED_GAP_REM}rem`,
                maxWidth: scalePx(ANGLED_MAX_PX),
                transformOrigin: 'left top',
                transform: `rotate(${ANGLE_DEG}deg)`,
              }}
            >
              {system?.name}
            </span>
          );
        })}
      </div>
    );
  }
  return (
    <div data-orientation="across" className="relative h-4">
      {labels.map((label) => {
        const system = model.systems[label.index];
        return (
          <span
            key={label.index}
            data-label={label.index}
            className={cx(
              'absolute top-0.5 truncate leading-none',
              label.index === 0 ? 'text-left' : label.index === last ? 'text-right' : 'text-center',
              system?.flag ? 'text-warning' : 'text-text-dim'
            )}
            style={{ left: percent(label.leftPx), width: percent(label.widthPx) }}
          >
            {system?.name}
          </span>
        );
      })}
    </div>
  );
}

export function RouteChart({ model }: { model: RouteChartModel }) {
  const [ref, measured] = useElementWidth();
  const outerPx = measured > 0 ? measured : FALLBACK_WIDTH_PX;
  const first = routeLabels(model.systems, model.labels, outerPx);
  const reserve =
    first.orientation === 'angled'
      ? angledReach(first.labels.map((label) => model.systems[label.index]?.name ?? '')) *
        Math.cos(ANGLE_RAD)
      : 0;
  const widthPx = Math.max(1, outerPx - reserve);
  const labelLayout = reserve > 0 ? routeLabels(model.systems, model.labels, widthPx) : first;
  const count = model.systems.length;
  const layout = pipLayout(count, widthPx);
  const kills = killFractions(model.systems);
  const flagged = model.systems.some((system) => system.flag !== undefined);
  return (
    <div ref={ref} aria-hidden="true" className="min-w-0 text-[0.6875rem]">
      <div style={{ marginRight: reserve }}>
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
        <Labels model={model} widthPx={widthPx} layout={labelLayout} />
      </div>
    </div>
  );
}
