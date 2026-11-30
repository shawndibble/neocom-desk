import { spanProgress, type TimeWindow } from '@/engine/timeline';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { countdownLead, formatCountdown } from '@/lib/duration';
import type {
  BulletChartModel,
  ChartColor,
  ChartModel,
  RingChartModel,
  TimelineChartModel,
} from '../charts/types';
import type { WidgetSize } from '../kinds';
import { joinNotes, sizeLadder } from './builderKit';
import { entityLanes, timelineWindow, type FrameClock } from './timelineFrame';

const J = 'widgetCharts.jumpTimers';

export interface JumpClock {
  key: 'clone' | 'fatigue';
  label: string;
  endsAt: number;
  startsAt?: number;
}

interface JumpChartInput extends FrameClock {
  running: readonly JumpClock[];
  idle: readonly string[];
}

const COLOR: Record<JumpClock['key'], ChartColor> = { clone: 's1', fatigue: 's2' };

const leftText = (timer: JumpClock, now: number) => formatCountdown((timer.endsAt - now) / 1000);

function ring({ t, now }: JumpChartInput, timer: JumpClock): RingChartModel {
  const progress = spanProgress({ atMs: timer.endsAt, startMs: timer.startsAt }, now);
  const percent = Math.floor(progress.fraction * 100);
  return {
    kind: 'ring',
    fraction: progress.fraction,
    color: COLOR[timer.key],
    centre: countdownLead((timer.endsAt - now) / 1000),
    lines: [timer.label, t(`${J}.ring.${progress.basis}`)],
    time: {
      subject: timer.label,
      kind: t('overview.widgets.jumpTimers.title'),
      atMs: timer.endsAt,
      ...(timer.startsAt !== undefined && { startMs: timer.startsAt }),
    },
    summary: t(`${J}.ring.summary.${progress.basis}`, {
      timer: timer.label,
      left: leftText(timer, now),
      percent,
    }),
  };
}

function bullets(input: JumpChartInput): BulletChartModel | undefined {
  const { t, now, running, idle } = input;
  const rows = running.flatMap((timer) =>
    timer.startsAt === undefined
      ? []
      : [
          {
            key: timer.key,
            label: timer.label,
            value: (timer.endsAt - now) / HOUR_MS,
            max: (timer.endsAt - timer.startsAt) / HOUR_MS,
            color: COLOR[timer.key],
            text: leftText(timer, now),
          },
        ]
  );
  if (rows.length === 0) return undefined;
  return {
    kind: 'bullet',
    rows,
    note: joinNotes(t(`${J}.bullet.note`), ...idle),
    summary: t(`${J}.bullet.summary`, {
      timers: rows.map((row) => `${row.label} ${row.text}`).join(', '),
    }),
  };
}

function timeline(
  input: JumpChartInput,
  { leadMs, minMs }: { leadMs: number; minMs: number }
): TimelineChartModel {
  const { t, now, running, idle } = input;
  const spans = running.map((timer) => ({
    key: timer.key,
    label: leftText(timer, now),
    atMs: timer.endsAt,
    ...(timer.startsAt === undefined ? {} : { startMs: timer.startsAt }),
  }));
  const earliest = Math.min(now - leadMs, ...running.map((timer) => timer.startsAt ?? now));
  const window: TimeWindow = {
    ...timelineWindow(spans, input, { leadMs, minMs }),
    fromMs: Math.max(now - DAY_MS, earliest),
  };
  return entityLanes(input, window, {
    lanes: running.map((timer, i) => ({
      key: timer.key,
      label: timer.label,
      spans: [spans[i]!],
      color: COLOR[timer.key],
    })),
    maxLanes: running.length,
    maxRows: 1,
    color: 's1',
    note: joinNotes(t(`${J}.timeline.note`), ...idle),
    summary: ({ shown }) =>
      t(`${J}.timeline.summary`, {
        count: shown,
        timers: running.map((timer) => `${timer.label} ${leftText(timer, now)}`).join(', '),
      }),
  });
}

export function jumpTimerCharts(
  input: JumpChartInput
): Partial<Record<WidgetSize, ChartModel>> | undefined {
  const running = [...input.running].sort((a, b) => a.endsAt - b.endsAt);
  const last = running.at(-1);
  if (!last) return undefined;
  const sorted = { ...input, running };
  const small = ring(sorted, last);
  return sizeLadder({
    S: small,
    M: bullets(sorted) ?? small,
    L: timeline(sorted, { leadMs: HOUR_MS, minMs: DAY_MS }),
    F: timeline(sorted, { leadMs: 6 * HOUR_MS, minMs: 2 * DAY_MS }),
  });
}
