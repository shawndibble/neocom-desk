import type { SurveySummary } from '@/engine/survey/series';
import type { CharacterBoardItemKind } from '@/engine/character/board';
import type { DeadlineSeverity } from '@/engine/character/severity';
import type { PlacedSpan, TimeWindow } from '@/engine/timeline';

export type ChartColor =
  | 'accent'
  | 'neutral'
  | 'warning'
  | 'success'
  | 'iskPos'
  | 'iskNeg'
  | 's1'
  | 's2'
  | 's3'
  | 's4'
  | 's5';

export type ChartTone = ChartColor | CharacterBoardItemKind;

export interface ChartTipRow {
  label?: string;
  value: string;
  tone?: 'good' | 'bad';
  sub?: string;
}

export interface ChartTipWhen {
  atMs: number;
  fromMs?: number;
}

export interface ChartTip {
  title: string;
  caption?: string;
  swatch?: string;
  when?: ChartTipWhen;
  rows: ChartTipRow[];
  footer?: string;
}

interface ChartBase {
  summary: string;
  note?: string;
}

export interface AreaChartModel extends ChartBase {
  kind: 'area';
  values: number[];
  low: string;
  high: string;
  rangeLabel?: string;
  tips?: ChartTip[];
}

export interface BarsChartModel extends ChartBase {
  kind: 'bars';
  values: number[];
  max: string;
  xStart?: string;
  xEnd?: string;
  ref?: { value: number; label: string };
  gains?: boolean;
  barLabels?: string[];
  tips?: ChartTip[];
}

export interface RichRow {
  cells?: string[];
}

export interface LinkedRichRow extends RichRow {
  to?: string;
}

export interface HBarRow extends LinkedRichRow {
  key: string;
  label: string;
  share: number;
  text: string;
  color?: ChartColor;
}

export interface HBarsChartModel extends ChartBase {
  kind: 'hbars';
  rows: HBarRow[];
}

export interface BulletRow extends LinkedRichRow {
  key: string;
  label: string;
  value: number;
  max: number;
  target?: number;
  color: ChartTone;
  text: string;
}

export interface BulletChartModel extends ChartBase {
  kind: 'bullet';
  rows: BulletRow[];
  more?: string;
}

export interface MultiplesPanel {
  key: string;
  title: string;
  rows: BulletRow[];
}

export interface MultiplesChartModel extends ChartBase {
  kind: 'multiples';
  panels: MultiplesPanel[];
}

export interface DonutPart {
  key: string;
  label: string;
  value: number;
  text?: string;
  figure?: string;
  color: ChartTone;
}

export interface DonutChartModel extends ChartBase {
  kind: 'donut';
  parts: DonutPart[];
  of?: number;
  centre: string;
  centreNote: string;
}

export interface StackPart {
  key: string;
  label: string;
  value: number;
  text: string;
  color: ChartColor;
  unlabelled?: boolean;
}

export interface StackChartModel extends ChartBase {
  kind: 'stack';
  parts: StackPart[];
}

export interface StackedAreaChartModel extends ChartBase {
  kind: 'stackedArea';
  layers: { key: string; values: number[]; color: ChartColor }[];
  parts: StackPart[];
  max: string;
  xStart?: string;
  xEnd?: string;
  tips?: ChartTip[];
}

export interface StackRow {
  key: string;
  label: string;
  parts: { key: string; value: number; color: ChartColor }[];
  text?: string;
}

export interface StackRowsChartModel extends ChartBase {
  kind: 'stackRows';
  rows: StackRow[];
  legend: StackPart[];
}

export interface SparkRow extends LinkedRichRow {
  key: string;
  label: string;
  values: number[];
  text: string;
  color?: ChartColor;
}

export interface SparkChartModel extends ChartBase {
  kind: 'spark';
  rows: SparkRow[];
}

export interface GanttRow {
  key: string;
  label: string;
  startMs: number;
  endMs: number;
  text: string;
  color: ChartColor;
}

export interface GanttChartModel extends ChartBase {
  kind: 'gantt';
  rows: GanttRow[];
  axis: { from: number; to: number; now: number };
  labels: { from: string; now: string; to: string };
  fallback: HBarsChartModel;
}

export interface SurveyChartModel extends ChartBase {
  kind: 'survey';
  data: SurveySummary;
}

export interface OmegaChartModel extends ChartBase {
  kind: 'omega';
  bars: { key: string; label: string; net: number; partial: boolean; tip: ChartTip }[];
  lines: { value: number; label: string }[];
}

export interface LinesChartModel extends ChartBase {
  kind: 'lines';
  series: {
    key: string;
    label: string;
    color: ChartColor;
    end: string;
    values: (number | null)[];
  }[];
  low?: string;
  high?: string;
  rangeLabel?: string;
  xStart?: string;
  xEnd?: string;
  tips?: ChartTip[];
}

export interface RingTime {
  subject: string;
  kind: string;
  atMs: number;
  startMs?: number;
}

export interface RingChartModel extends ChartBase {
  kind: 'ring';
  fraction: number;
  color: ChartTone;
  centre: string;
  lines: string[];
  time?: RingTime;
}

export interface AgendaRow {
  key: string;
  label: string;
  when: string;
  clock: CharacterBoardItemKind;
  tone: DeadlineSeverity;
  atMs?: number;
  startMs?: number;
}

export interface AgendaChartModel extends ChartBase {
  kind: 'agenda';
  days: { key: string; label: string; rows: AgendaRow[] }[];
}

export interface TimelineMark extends PlacedSpan {
  color?: ChartTone;
}

export interface TimelineTrackModel {
  key: string;
  color: ChartTone;
  marks: TimelineMark[];
  rows: number;
  detail?: string;
  more?: string;
}

export interface TimelineLaneModel extends TimelineTrackModel {
  label: string;
  tracks?: TimelineTrackModel[];
}

export interface TimelineChartModel extends ChartBase {
  kind: 'timeline';
  axis: { from: number; to: number; now: number };
  nowLabel: string;
  ticks: { key: string; atMs: number; label: string }[];
  bands: TimeWindow[];
  bandLabel: string;
  bandsHidden?: boolean;
  lanes: TimelineLaneModel[];
  moreLanes?: string;
}

export interface PunchcardChartModel extends ChartBase {
  kind: 'punchcard';
  rows: { key: string; label: string }[];
  values: number[][];
  color: ChartTone;
  hourLabels: { hour: number; label: string }[];
  downtime?: { hour: number; label: string };
}

export interface TreemapTile {
  key: string;
  label: string;
  value: number;
  text: string;
  color: ChartTone;
}

export interface TreemapChartModel extends ChartBase {
  kind: 'treemap';
  items: TreemapTile[];
}

export type CalendarScaleKind =
  { kind: 'diverging'; gain: string; loss: string } | { kind: 'single'; color: ChartTone };

export interface CalendarHeatmapChartModel extends ChartBase {
  kind: 'calendar';
  days: { key: string; dayMs: number; value: number | null }[];
  weekStartsOn: number;
  weekdayLabels: { row: number; label: string }[];
  monthLabels: { col: number; label: string }[];
  scale: CalendarScaleKind;
  legend: { less: string; more: string };
}

export interface RouteSystem {
  key: string;
  name: string;
  security: number | null;
  kills?: number;
  flag?: string;
}

export type RouteLabels = 'ends' | 'danger' | 'all';

export interface RouteChartModel extends ChartBase {
  kind: 'route';
  systems: RouteSystem[];
  showKills: boolean;
  labels: RouteLabels;
  killsLabel?: string;
}

export interface WaterfallTotal {
  label: string;
  value: number;
  text: string;
}

export interface WaterfallStep {
  key: string;
  label: string;
  delta: number;
  text: string;
}

export interface WaterfallBaseline {
  value: number;
  text: string;
}

export interface WaterfallChartModel extends ChartBase {
  kind: 'waterfall';
  start?: WaterfallTotal;
  steps: WaterfallStep[];
  end: WaterfallTotal;
  baseline?: WaterfallBaseline;
}

export type SingleChartModel =
  | AreaChartModel
  | BarsChartModel
  | HBarsChartModel
  | BulletChartModel
  | MultiplesChartModel
  | GanttChartModel
  | DonutChartModel
  | StackChartModel
  | StackedAreaChartModel
  | StackRowsChartModel
  | SparkChartModel
  | SurveyChartModel
  | OmegaChartModel
  | LinesChartModel
  | RingChartModel
  | AgendaChartModel
  | TimelineChartModel
  | PunchcardChartModel
  | TreemapChartModel
  | CalendarHeatmapChartModel
  | RouteChartModel
  | WaterfallChartModel;

export interface PairChartModel {
  kind: 'pair';
  summary: string;
  note?: undefined;
  first: SingleChartModel;
  second: SingleChartModel;
}

export type ChartModel = SingleChartModel | PairChartModel;
