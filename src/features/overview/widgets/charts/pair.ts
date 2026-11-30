import { calendarLayout, calendarMaxWidthRem } from './calendarGeometry';
import type { PairChartModel, SingleChartModel } from './types';

export const pairOf = (first: SingleChartModel, second: SingleChartModel): PairChartModel => ({
  kind: 'pair',
  first,
  second,
  summary: `${first.summary} ${second.summary}`,
});

export const CALENDAR_PAIR_HEIGHT = 200;

interface IntrinsicSize {
  maxWidthRem: number;
  height: number;
}

function intrinsicSize(model: SingleChartModel): IntrinsicSize | null {
  switch (model.kind) {
    case 'calendar':
      return {
        maxWidthRem: calendarMaxWidthRem(calendarLayout(model.days, model.weekStartsOn).weeks),
        height: CALENDAR_PAIR_HEIGHT,
      };
    default:
      return null;
  }
}

const track = (model: SingleChartModel): string => {
  const own = intrinsicSize(model);
  return own ? `minmax(0, ${own.maxWidthRem}rem)` : 'minmax(0, 1fr)';
};

export const pairHeight = (model: PairChartModel, height: number): number =>
  intrinsicSize(model.first)?.height ?? intrinsicSize(model.second)?.height ?? height;

export const pairColumns = (model: PairChartModel): string =>
  `${track(model.first)} ${track(model.second)}`;
