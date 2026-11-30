import { useTranslation } from 'react-i18next';
import { cx } from '@/lib/cx';
import { scalePx } from '@/lib/fontScale';
import { useElementWidth } from '@/lib/useElementWidth';
import { squarify } from '@/engine/treemap';
import { MarkTip } from './MarkTip';
import { useMarkTip } from './useMarkTip';
import { toneColor } from './palette';
import { treemapTip } from './tipContent';
import type { TreemapChartModel, TreemapTile } from './types';

const FALLBACK_WIDTH = 320;
const HEIGHT_PX = { short: 112, tall: 144 };
const LABEL_MIN_PX = { w: 64, h: 30 };
const EDGE = 0.5;
const TINTS = [45, 36, 27, 18];

const tintOf = (rank: number, count: number): number =>
  TINTS[Math.min(TINTS.length - 1, Math.floor((rank * TINTS.length) / Math.max(1, count)))]!;

const ranked = (tile: TreemapTile) => tile.color !== 'neutral';

export function Treemap({ model, tall = false }: { model: TreemapChartModel; tall?: boolean }) {
  const [ref, measured] = useElementWidth();
  const width = measured > 0 ? measured : FALLBACK_WIDTH;
  const height = scalePx(tall ? HEIGHT_PX.tall : HEIGHT_PX.short);
  const labelMin = { w: scalePx(LABEL_MIN_PX.w), h: scalePx(LABEL_MIN_PX.h) };
  const tiles = model.items.filter((item) => item.value > 0).sort((a, b) => b.value - a.value);
  const byKey = new Map(tiles.map((tile) => [tile.key, tile]));
  const rects = squarify(tiles, { x: 0, y: 0, w: width, h: height });
  const total = tiles.reduce((sum, tile) => sum + tile.value, 0);
  const { t } = useTranslation();
  const { active, bind, close } = useMarkTip();
  const order = rects.filter((rect) => ranked(byKey.get(rect.key)!)).map((rect) => rect.key);
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={cx('relative w-full overflow-hidden rounded-[1px]', tall ? 'h-36' : 'h-28')}
    >
      {rects.map((rect) => {
        const tile = byKey.get(rect.key)!;
        const right = rect.x + rect.w < width - EDGE;
        const bottom = rect.y + rect.h < height - EDGE;
        const labelled = rect.w >= labelMin.w && rect.h >= labelMin.h;
        const tone = toneColor(tile.color);
        const tint = ranked(tile)
          ? tintOf(order.indexOf(rect.key), order.length)
          : TINTS[TINTS.length - 1]!;
        return (
          <div
            key={rect.key}
            {...bind(rect.key)}
            data-tile={rect.key}
            className="absolute"
            style={{
              left: `${((rect.x / width) * 100).toFixed(3)}%`,
              top: `${((rect.y / height) * 100).toFixed(3)}%`,
              width: `${((rect.w / width) * 100).toFixed(3)}%`,
              height: `${((rect.h / height) * 100).toFixed(3)}%`,
            }}
          >
            <div
              className={cx(
                'absolute top-0 left-0 overflow-hidden rounded-[1px] px-1.5 py-1',
                right ? 'right-px' : 'right-0',
                bottom ? 'bottom-px' : 'bottom-0'
              )}
              style={{
                backgroundColor: `color-mix(in oklab, ${tone} ${tint}%, transparent)`,
                boxShadow: `inset 0 0 0 1px ${tone}`,
              }}
            >
              {labelled && (
                <>
                  <span className="block truncate text-[0.6875rem] leading-tight font-semibold text-text">
                    {tile.label}
                  </span>
                  {tile.text && (
                    <span className="block truncate text-[0.6875rem] leading-tight text-text-dim tabular-nums">
                      {tile.text}
                    </span>
                  )}
                </>
              )}
            </div>
            {active === rect.key && (
              <MarkTip tip={treemapTip(tile, total, tone, t)} onClose={close} />
            )}
          </div>
        );
      })}
    </div>
  );
}
