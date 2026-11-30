import { useEffect, useState } from 'react';
import { cx } from '@/lib/cx';
import { squarify } from '@/engine/treemap';
import { toneColor } from './palette';
import type { TreemapChartModel, TreemapTile } from './types';

const TREEMAP_TILES = 8;
const FALLBACK_WIDTH = 320;
const REM = 16;
const LABEL_MIN = { w: 64, h: 30 };
const EDGE = 0.5;
const TINTS = [45, 36, 27, 18];
const MORE_KEY = 'more';

const tintOf = (rank: number, count: number): number =>
  TINTS[Math.min(TINTS.length - 1, Math.floor((rank * TINTS.length) / Math.max(1, count)))]!;

function foldTiles(model: TreemapChartModel): TreemapTile[] {
  const tiles = model.items.filter((item) => item.value > 0).sort((a, b) => b.value - a.value);
  if (tiles.length <= TREEMAP_TILES) return tiles;
  if (model.more === undefined) return tiles.slice(0, TREEMAP_TILES);
  const rest = tiles.slice(TREEMAP_TILES - 1);
  return [
    ...tiles.slice(0, TREEMAP_TILES - 1),
    {
      key: MORE_KEY,
      label: model.more,
      value: rest.reduce((sum, item) => sum + item.value, 0),
      text: '',
      color: 'neutral',
    },
  ];
}

function useWidth(node: HTMLDivElement | null): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!node || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const next = entries[entries.length - 1]?.contentRect.width;
      if (next !== undefined) setWidth(next);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);
  return width;
}

export function Treemap({ model, tall = false }: { model: TreemapChartModel; tall?: boolean }) {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const measured = useWidth(node);
  const width = measured > 0 ? measured : FALLBACK_WIDTH;
  const height = (tall ? 9 : 7) * REM;
  const tiles = foldTiles(model);
  const byKey = new Map(tiles.map((tile) => [tile.key, tile]));
  const rects = squarify(tiles, { x: 0, y: 0, w: width, h: height });
  const ranked = rects.filter((rect) => rect.key !== MORE_KEY).map((rect) => rect.key);
  return (
    <div
      ref={setNode}
      aria-hidden="true"
      className={cx('relative w-full overflow-hidden rounded-[1px]', tall ? 'h-36' : 'h-28')}
    >
      {rects.map((rect) => {
        const tile = byKey.get(rect.key)!;
        const right = rect.x + rect.w < width - EDGE;
        const bottom = rect.y + rect.h < height - EDGE;
        const labelled = rect.w >= LABEL_MIN.w && rect.h >= LABEL_MIN.h;
        const tone = toneColor(tile.color);
        const tint =
          rect.key === MORE_KEY
            ? TINTS[TINTS.length - 1]!
            : tintOf(ranked.indexOf(rect.key), ranked.length);
        return (
          <div
            key={rect.key}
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
          </div>
        );
      })}
    </div>
  );
}
