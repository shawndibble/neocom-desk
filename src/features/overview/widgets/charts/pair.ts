import { calendarLayout, calendarMaxWidthRem } from './calendarGeometry';
import type { PairChartModel, SingleChartModel } from './types';

export const pairOf = (first: SingleChartModel, second: SingleChartModel): PairChartModel => ({
  kind: 'pair',
  first,
  second,
  summary: `${first.summary} ${second.summary}`,
});

const track = (model: SingleChartModel): string => {
  if (model.kind !== 'calendar') return 'minmax(0, 1fr)';
  const { weeks } = calendarLayout(model.days, model.weekStartsOn);
  return `minmax(0, ${calendarMaxWidthRem(weeks)}rem)`;
};

export const CALENDAR_PAIR_HEIGHT = 200;

export const pairHeight = (model: PairChartModel, height: number): number =>
  model.first.kind === 'calendar' || model.second.kind === 'calendar'
    ? CALENDAR_PAIR_HEIGHT
    : height;

export const pairColumns = (model: PairChartModel): string =>
  `${track(model.first)} ${track(model.second)}`;
