import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { securityStatusColor } from '@/engine/securityStatus';
import { cx } from '@/lib/cx';
import {
  killFractions,
  labelWidthPx,
  pipLayout,
  routeLabels,
  type PipLayout,
} from './routeGeometry';
import type { RouteChartModel, RouteSystem } from './types';

const FALLBACK_WIDTH_PX = 300;
const UPRIGHT_MAX_PX = 112;
const KILL_BAR_MAX_REM = 0.375;
const MIN_KILL_PERCENT = 8;

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.getBoundingClientRect().width);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect.width;
      if (next !== undefined) setWidth(next);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

const slot = (index: number, count: number, layout: PipLayout): CSSProperties => ({
  left: `${(index / count) * 100}%`,
  width: `calc(${100 / count}% - ${layout.gapPx}px)`,
});

const pipColor = (system: RouteSystem) =>
  system.security === null ? undefined : securityStatusColor(system.security);

function Labels({ model, widthPx }: { model: RouteChartModel; widthPx: number }) {
  const { orientation, labels } = routeLabels(model.systems, model.labels, widthPx);
  const last = model.systems.length - 1;
  const percent = (px: number) => `${(px / widthPx) * 100}%`;
  if (orientation === 'upright') {
    const tallest = Math.max(
      0,
      ...labels.map((label) => labelWidthPx(model.systems[label.index]?.name ?? ''))
    );
    return (
      <div
        data-orientation="upright"
        className="relative"
        style={{ height: `${Math.min(UPRIGHT_MAX_PX, tallest) / 16}rem` }}
      >
        {labels.map((label) => {
          const system = model.systems[label.index];
          return (
            <span
              key={label.index}
              data-label={label.index}
              className={cx(
                'absolute top-0 max-h-full truncate text-center leading-[0.875rem] [writing-mode:vertical-rl] rotate-180',
                system?.flag ? 'text-warning' : 'text-text-dim'
              )}
              style={{ left: percent(label.leftPx), width: `${label.widthPx}px` }}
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
            style={{ left: percent(label.leftPx), width: `${label.widthPx}px` }}
          >
            {system?.name}
          </span>
        );
      })}
    </div>
  );
}

export function RouteStrip({ model }: { model: RouteChartModel }) {
  const [ref, measured] = useWidth();
  const widthPx = measured > 0 ? measured : FALLBACK_WIDTH_PX;
  const count = model.systems.length;
  const layout = pipLayout(count, widthPx);
  const kills = killFractions(model.systems);
  const flagged = model.systems.some((system) => system.flag !== undefined);
  return (
    <div ref={ref} aria-hidden="true" className="min-w-0 text-[0.6875rem]">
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
      <Labels model={model} widthPx={widthPx} />
    </div>
  );
}
