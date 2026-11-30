import type { CSSProperties, RefObject } from 'react';
import { chartLabelWidthPx } from '@/lib/chartLabelFit';
import { useElementWidth } from '@/lib/useElementWidth';
import type { LinkedRichRow, RichRow } from './types';

const XS_SCALE = 12 / 11;
const GAP_PX = 8;
const MIN_MARK_PX = 48;
export const CARET_PX = 20;

const textPx = (text: string): number => Math.ceil(chartLabelWidthPx(text) * XS_SCALE);

export function cellWidths(rows: readonly RichRow[]): number[] {
  const count = Math.max(0, ...rows.map((row) => row.cells?.length ?? 0));
  return Array.from({ length: count }, (_, i) =>
    Math.max(...rows.map((row) => textPx(row.cells?.[i] ?? '')))
  );
}

export function fittedCells(widths: readonly number[], room: number | null): number[] {
  if (room === null) return [...widths];
  const kept: number[] = [];
  let used = 0;
  for (const width of widths) {
    used += width + GAP_PX;
    if (used > room) break;
    kept.push(width);
  }
  return kept;
}

export interface RichLayout {
  cells: number[];
  textWidth: number;
  linked: boolean;
}

export const labelWidthPx = (rows: readonly { label: string }[], capPx: number): number =>
  Math.min(capPx, Math.max(0, ...rows.map((row) => textPx(row.label))));

export function useRichLayout(
  rows: readonly (LinkedRichRow & { text: string })[],
  labelPx: number,
  markShare = 0
): [RefObject<HTMLDivElement | null>, RichLayout] {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const linked = rows.some((row) => row.to !== undefined);
  const textWidth = Math.max(0, ...rows.map((row) => textPx(row.text)));
  const reserved =
    labelPx +
    Math.max(MIN_MARK_PX, width * markShare) +
    textWidth +
    GAP_PX * 3 +
    (linked ? CARET_PX + GAP_PX : 0);
  const cells = fittedCells(cellWidths(rows), width === 0 ? null : width - reserved);
  return [ref, { cells, textWidth, linked }];
}

export function richColumns(
  label: string,
  { cells, textWidth, linked }: RichLayout,
  mark = 'minmax(0,1fr)'
): CSSProperties | undefined {
  if (cells.length === 0 && !linked) return undefined;
  const tracks = [
    `minmax(0,${label})`,
    mark,
    `${textWidth}px`,
    ...cells.map((px) => `${px}px`),
    ...(linked ? [`${CARET_PX}px`] : []),
  ];
  return { gridTemplateColumns: tracks.join(' ') };
}
