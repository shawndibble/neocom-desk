import type { CSSProperties } from 'react';
import { cx } from '@/lib/cx';
import type { WidgetSize } from '../kinds';
import { chartHeight } from '../sizes';
import { AreaChart } from './AreaChart';
import { Bars } from './Bars';
import { Bullet } from './Bullet';
import { Donut } from './Donut';
import { Multiples } from './Multiples';
import { Gantt } from './Gantt';
import { HBars } from './HBars';
import { Sparklines } from './Sparklines';
import { StackBar } from './StackBar';
import { StackedArea } from './StackedArea';
import { StackRows } from './StackRows';
import { Lines } from './Lines';
import { OmegaCoverage } from './OmegaCoverage';
import { SurveyVolume } from './SurveyVolume';
import { Agenda } from './Agenda';
import { Ring } from './Ring';
import { Timeline } from './Timeline';
import { Punchcard } from './Punchcard';
import { Treemap } from './Treemap';
import { CalendarHeatmap } from './CalendarHeatmap';
import { RouteChart } from './RouteChart';
import { Waterfall } from './Waterfall';
import { agendaRows, donutSize, ganttRows, hbarRows, RING_SIZE, sparkRows } from './sizing';
import { pairColumns, pairHeight } from './pair';
import type { ChartModel, PairChartModel, SingleChartModel } from './types';

function Drawing({
  model,
  size,
  height = chartHeight[size],
}: {
  model: SingleChartModel;
  size: WidgetSize;
  height?: number;
}) {
  switch (model.kind) {
    case 'area':
      return <AreaChart model={model} height={height} />;
    case 'bars':
      return <Bars model={model} height={height} />;
    case 'hbars':
      return <HBars model={model} maxRows={hbarRows(size)} />;
    case 'bullet':
      return <Bullet model={model} />;
    case 'multiples':
      return <Multiples model={model} />;
    case 'gantt':
      return size === 'S' ? (
        <HBars model={model.fallback} maxRows={hbarRows(size)} />
      ) : (
        <Gantt model={model} maxRows={ganttRows(size)} />
      );
    case 'donut':
      return <Donut model={model} size={donutSize(size)} />;
    case 'stack':
      return <StackBar model={model} />;
    case 'stackedArea':
      return <StackedArea model={model} height={height} compact={size === 'S'} />;
    case 'stackRows':
      return <StackRows model={model} maxRows={hbarRows(size)} />;
    case 'spark':
      return <Sparklines model={model} maxRows={sparkRows(size)} />;
    case 'omega':
      return <OmegaCoverage model={model} size={size} />;
    case 'lines':
      return <Lines model={model} height={height} />;
    case 'survey':
      return <SurveyVolume summary={model.data} size={size} />;
    case 'ring':
      return <Ring model={model} size={RING_SIZE} />;
    case 'agenda':
      return <Agenda model={model} maxRows={agendaRows(size)} />;
    case 'timeline':
      return <Timeline model={model} />;
    case 'punchcard':
      return <Punchcard model={model} />;
    case 'treemap':
      return <Treemap model={model} tall={size === 'L' || size === 'F'} />;
    case 'calendar':
      return <CalendarHeatmap model={model} />;
    case 'route':
      return <RouteChart model={model} />;
    case 'waterfall':
      return <Waterfall model={model} height={height} />;
    default: {
      const unknown: never = model;
      return unknown;
    }
  }
}

const NOTE = 'text-[0.6875rem] text-text-dim';

function Part({
  model,
  size,
  height,
}: {
  model: SingleChartModel;
  size: WidgetSize;
  height: number;
}) {
  return (
    <div data-pair-part={model.kind} className="grid min-w-0 content-start gap-1.5">
      <Drawing model={model} size={size} height={height} />
      {model.note && <p className={NOTE}>{model.note}</p>}
    </div>
  );
}

function Pair({ model, size }: { model: PairChartModel; size: WidgetSize }) {
  const height = pairHeight(model, chartHeight[size]);
  return (
    <div className="@container">
      <div
        data-pair
        className="grid gap-x-6 gap-y-4 @2xl:[grid-template-columns:var(--pair-columns)]"
        style={{ '--pair-columns': pairColumns(model) } as CSSProperties}
      >
        <Part model={model.first} size={size} height={height} />
        <Part model={model.second} size={size} height={height} />
      </div>
    </div>
  );
}

export function Chart({
  model,
  size,
  className,
}: {
  model: ChartModel;
  size: WidgetSize;
  className?: string;
}) {
  return (
    <div data-card-click-ignore className={cx('grid gap-1.5', className)}>
      {model.kind === 'pair' ? (
        <Pair model={model} size={size} />
      ) : (
        <>
          <Drawing model={model} size={size} />
          {model.note && <p className={NOTE}>{model.note}</p>}
        </>
      )}
      <p className="sr-only">{model.summary}</p>
    </div>
  );
}
