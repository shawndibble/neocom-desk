import { worstSeverity, type DeadlineSeverity } from '@/engine/character/severity';
import { mergeByCorporation } from '@/engine/corp/acrossCorps';
import { mergeCorpBoards, type CorpBoardItem } from '@/engine/corp/board';
import {
  DEADLINE_STRIP_DAYS,
  DUE_SOON_WINDOW_MS,
  deadlinesByDay,
  dueSoon,
} from '@/engine/corp/deadlines';
import type { DayZone } from '@/engine/localDay';
import type { CorporationIndustryJob } from '@/esi/endpoints';
import { structureStateLabel } from '@/features/corp/boardSources';
import { activityI18nKey, isCompletingSoon } from '@/features/industry/jobs';
import { formatCountdown, formatDuration } from '@/lib/duration';
import { formatDateOnly } from '@/lib/timestamp';
import { CORP_CACHE_WINDOW_MS } from '../../data/corpCards';
import type { BarsChartModel } from '../charts/types';
import {
  blank,
  corpUnreadable,
  count,
  sizeLadder,
  statusOf,
  UNKNOWN,
  type Builder,
} from './builderKit';
import { corpCell, fractionBar } from './cellKit';
import { hbarsFromRows } from './chartBuilders';
import type { CorpLabel } from '@/features/corp/corpTicker';
import { boardOf, readableSources } from './corpDeadlineSources';
import type { CorpJobsFeed } from './corpFeeds';
import { corpReads, flagPartlyFailed, oldestRead } from './corpAcrossKit';
import { elapsedShare, jobBars } from './industryModels';
import { industryJobCharts, jobStateStack, ownerLanes, type JobOwner } from './industryCharts';
import { besideTable } from '../tableModel';
import { besideNarrow } from '../charts/sizing';
import { shortStructureName } from '@/features/corp/structures/structureRows';
import type {
  BuildContext,
  Feeds,
  FeedState,
  KindView,
  NumberSecondary,
  RowDetailModel,
  TableCell,
  TableModel,
  TableRowModel,
} from './types';
import type { Translate } from '@/lib/translate';

function subjectOf(item: CorpBoardItem): string {
  return item.kind === 'jobDelivery' ? item.subject : shortStructureName(item.subject);
}

function whatOf(item: CorpBoardItem, t: Translate): string {
  switch (item.kind) {
    case 'structureFuel':
      return t(item.timing === 'passed' ? 'corp.board.detail.fuelDry' : 'corp.board.detail.fuel');
    case 'structureTimer':
      return item.detail === 'unanchoring'
        ? t('corp.board.detail.unanchoring')
        : t('corp.board.detail.stateTimer', { state: structureStateLabel(item.detail) });
    case 'moonExtraction':
      return t(
        item.detail === 'decay' ? 'corp.board.detail.moonDecay' : 'corp.board.detail.moonArrival'
      );
    case 'jobDelivery':
      return t('corp.board.detail.jobReady');
    case 'serviceOffline':
      return t('corp.board.detail.serviceOffline', { service: item.detail });
    case 'sovRaid':
      return t(`corp.board.detail.sovRaid.${item.detail}`);
    case 'sovHubFuel':
      return t('corp.board.detail.hubReagents');
  }
}

function whenOf(item: CorpBoardItem, t: Translate): string {
  if (item.timing === 'untimed') return t('corp.board.noTimer');
  if (item.timing === 'passed') return t('corp.board.dry');
  if (item.withinStaleWindow) return t('corp.board.underCacheWindow');
  const remainingMs = item.remainingMs ?? 0;
  if (remainingMs <= 0) {
    return t('corp.board.overdueFor', { duration: formatDuration(-remainingMs / 1000) });
  }
  return formatCountdown(remainingMs / 1000);
}

function dayChart(
  t: Translate,
  items: readonly CorpBoardItem[],
  now: number,
  zone: DayZone
): BarsChartModel | undefined {
  const days = deadlinesByDay(items, now, DEADLINE_STRIP_DAYS, zone);
  const total = days.reduce((sum, day) => sum + day.count, 0);
  if (total === 0) return undefined;
  const labelOf = (startMs: number, index: number) =>
    index === 0 ? t('corp.standing.strip.today') : formatDateOnly(new Date(startMs), zone);
  const severityOf = (severity: DeadlineSeverity | null) =>
    t(`corp.board.severity.${severity ?? 'clear'}`);
  const detail = days
    .map((day, index) => ({ day, index }))
    .filter(({ day }) => day.count > 0)
    .map(({ day, index }) =>
      t('corp.standing.strip.describeDay', {
        day: labelOf(day.startMs, index),
        count: day.count,
        severity: severityOf(day.severity),
      })
    )
    .join('; ');
  return {
    kind: 'bars',
    values: days.map((day) => day.count),
    max: String(Math.max(...days.map((day) => day.count))),
    xStart: t('corp.standing.strip.today'),
    xEnd: formatDateOnly(new Date(days[days.length - 1]!.startMs), zone),
    tips: days.map((day, index) => ({
      title: labelOf(day.startMs, index),
      rows: [{ label: severityOf(day.severity), value: String(day.count) }],
    })),
    note: t('overview.widgets.corpDeadlines.chartNote', { days: days.length }),
    summary: t('corp.standing.strip.describe', { days: days.length, detail }),
  };
}

interface DeadlinesRead {
  loading: boolean;
  error: boolean;
  fetched: readonly Date[];
  fromCache: boolean;
}

function deadlinesView(
  board: readonly CorpBoardItem[],
  read: DeadlinesRead,
  { t, now, zone }: Pick<BuildContext, 't' | 'now' | 'zone'>,
  labels?: ReadonlyMap<number, CorpLabel>
): KindView {
  const items = board.filter((item) => item.kind !== 'jobDelivery');
  const timed = items.filter((item) => item.timing !== 'untimed');
  const due = dueSoon(items, now);
  const dueTone = worstSeverity(
    timed
      .filter(
        (item) =>
          item.timing === 'passed' || (item.deadlineMs ?? Infinity) - now <= DUE_SOON_WINDOW_MS
      )
      .map((item) => item.severity)
  );
  const corpOf = (item: CorpBoardItem) =>
    labels && item.corporationId !== undefined ? labels.get(item.corporationId) : undefined;

  const next = timed.find((item) => item.timing === 'timed' && (item.deadlineMs ?? 0) > now);
  const secondary: NumberSecondary | undefined = next
    ? {
        text: t('overview.widgets.corpDeadlines.next', {
          name: subjectOf(next),
          when: whenOf(next, t),
        }),
      }
    : undefined;

  const table: TableModel = {
    fitWidth: true,
    columns: [
      {
        key: 'subject',
        label: t('overview.widgets.corpDeadlines.col.subject'),
        priority: 0,
        minWidth: 120,
      },
      ...(labels
        ? [{ key: 'corp', label: t('overview.widgets.corpDeadlines.col.corp'), priority: 3 }]
        : []),
      {
        key: 'what',
        label: t('overview.widgets.corpDeadlines.col.what'),
        priority: 2,
        minWidth: 80,
        grow: true,
      },
      {
        key: 'when',
        label: t('overview.widgets.corpDeadlines.col.when'),
        align: 'end',
        priority: 1,
      },
    ],
    rows: timed.map((item): TableRowModel => {
      const corp = corpOf(item);
      return {
        key: item.id,
        cells: [
          subjectOf(item),
          ...(labels ? [corp ? corpCell(corp) : UNKNOWN] : []),
          whatOf(item, t),
          whenOf(item, t),
        ],
        tone: item.severity,
      };
    }),
  };

  return {
    ...blank(null, {
      ...statusOf(undefined, {
        loading: read.loading,
        hasData: true,
        isEmpty: timed.length === 0,
      }),
      error: read.error,
    }),
    fetchedAt:
      read.fetched.length > 0
        ? read.fetched.reduce((oldest, at) => (at < oldest ? at : oldest))
        : null,
    fromCache: read.fromCache,
    number: {
      value: count(due.total),
      unit: t('corp.standing.dueSoon'),
      secondary,
      notes:
        timed.length === 0
          ? undefined
          : [
              due.overdue > 0
                ? t('corp.standing.dueSoonOverdue', { count: due.overdue })
                : t('corp.standing.dueSoonNoneLate'),
            ],
      tone: due.total > 0 ? dueTone : 'clear',
    },
    rows: timed.map((item) => {
      const corp = corpOf(item);
      return {
        key: item.id,
        title: subjectOf(item),
        detail: corp ? `${corp.ticker} · ${whatOf(item, t)}` : whatOf(item, t),
        value: whenOf(item, t),
        tone: item.severity,
      };
    }),
    table,
    summary: t('overview.widgets.corpDeadlines.summary', {
      count: due.total,
      overdue: due.overdue,
    }),
    chart: dayChart(t, items, now, zone),
  };
}

function allCorpDeadlines(feeds: Feeds, ctx: BuildContext): KindView {
  const feed = feeds.corpDeadlinesAll;
  const data = feed?.data;
  if (!feed || !data) return blank(null, statusOf(feed));
  const reads = data.corporations.map((slice) => ({
    corporationId: slice.corporationId,
    read: readableSources(slice, ctx.now),
  }));
  const readable = reads.filter(({ read }) => read.readable);
  if (readable.length === 0) {
    if (data.corporations.some((slice) => slice.failed)) {
      return blank(null, { ...statusOf(feed), error: true });
    }
    const needsReauth = data.corporations.some(
      (slice) =>
        slice.structures?.needsReauth || slice.moonChunks?.needsReauth || slice.jobs?.needsReauth
    );
    return corpUnreadable(null, feed, needsReauth, ctx.t);
  }
  const board = mergeCorpBoards(
    readable.map(({ corporationId, read }) => ({
      corporationId,
      items: boardOf(read.sources, ctx.now),
    }))
  );
  return deadlinesView(
    board,
    {
      loading: feed.loading,
      error: data.corporations.some((slice) => slice.failed),
      fetched: readable.flatMap(({ read }) => read.fetched),
      fromCache: readable.some(({ read }) => read.fromCache),
    },
    ctx,
    readable.length > 1 || data.corporations.some((slice) => slice.moonChunks?.fromBook)
      ? data.labels
      : undefined
  );
}

export const corpDeadlines: Builder = (feeds, ctx) => {
  if (ctx.scopeAll) return allCorpDeadlines(feeds, ctx);
  const { t, now } = ctx;
  const list = [feeds.structures, feeds.moonChunks, feeds.corpJobs] as const;
  const pending = list.find((feed) => !feed || (!feed.data && feed.loading));
  const towers = feeds.corpStarbases;
  const towersPending = towers && !towers.data && towers.loading ? towers : undefined;
  const raids = feeds.corpSovereignty;
  const raidsPending = raids && !raids.data && raids.loading ? raids : undefined;
  const extraPending = towersPending ?? raidsPending;
  if (list.some((feed) => !feed) || pending !== undefined || extraPending !== undefined) {
    return blank(null, statusOf(pending ?? extraPending));
  }

  const read = readableSources(
    {
      structures: feeds.structures?.data,
      moonChunks: feeds.moonChunks?.data,
      jobs: feeds.corpJobs?.data,
      starbases: towers?.data,
      sovereignty: raids?.data,
    },
    now
  );
  const all = [...list, towers, raids];
  if (!read.readable) {
    const failed = all.find((feed) => feed && !feed.data && feed.error);
    if (failed) return blank(null, statusOf(failed));
    const needsReauth =
      Boolean(feeds.structures?.data?.needsReauth) ||
      Boolean(feeds.moonChunks?.data?.needsReauth) ||
      Boolean(feeds.corpJobs?.data?.needsReauth);
    return corpUnreadable(null, feeds.structures, needsReauth, t);
  }

  return deadlinesView(
    boardOf(read.sources, now),
    {
      loading: all.some((feed) => feed?.loading),
      error: all.some((feed) => Boolean(feed && !feed.data && feed.error)),
      fetched: read.fetched,
      fromCache: read.fromCache,
    },
    ctx
  );
};

interface JobFacts {
  job: CorporationIndustryJob;
  done: boolean;
  endMs: number;
  label: string;
  installer: string;
  tone: DeadlineSeverity;
  corp?: CorpLabel;
}

const byFinishedThenEnd = (a: JobFacts, b: JobFacts) =>
  Number(b.done) - Number(a.done) || a.endMs - b.endMs;

function jobFacts(data: CorpJobsFeed, t: Translate, now: number, corp?: CorpLabel): JobFacts[] {
  const facts = data.jobs
    .filter((job) => job.status === 'active' || job.status === 'ready')
    .map((job): JobFacts => {
      const endMs = Date.parse(job.end_date);
      const done = job.status === 'ready' || now >= endMs;
      const name =
        (job.product_type_id === undefined ? undefined : data.typeNames.get(job.product_type_id)) ??
        data.typeNames.get(job.blueprint_type_id) ??
        t('overview.board.unknownProduct');
      return {
        job,
        done,
        endMs,
        label: t('overview.board.jobSubject', { name, count: job.runs }),
        installer: data.installerNames.get(job.installer_id) ?? UNKNOWN,
        tone: done ? 'warning' : isCompletingSoon(job, now) ? 'watch' : 'clear',
        ...(corp ? { corp } : {}),
      };
    });
  return facts.sort(byFinishedThenEnd);
}

function jobsOne(feed: FeedState<CorpJobsFeed> | undefined, ctx: BuildContext): KindView {
  const data = feed?.data ?? null;
  if (!data) return blank(null, statusOf(feed));
  if (!data.readable) return corpUnreadable(null, feed, data.needsReauth, ctx.t);
  return jobsView(jobFacts(data, ctx.t, ctx.now), feed, data, ctx);
}

function jobsAcross(feeds: Feeds, ctx: BuildContext): KindView {
  const feed = feeds.corpJobsAll;
  const across = corpReads(feed, null, ctx.t, (one) => jobsOne(one, ctx));
  if ('view' in across) return across.view;
  const facts = mergeByCorporation(
    across.reads.map(({ corporationId, feed: read, label }) => ({
      corporationId,
      items: jobFacts(read, ctx.t, ctx.now, label),
    })),
    byFinishedThenEnd
  );
  return flagPartlyFailed(
    jobsView(facts, feed, oldestRead(across.reads), ctx),
    across.data.partlyFailed
  );
}

export const corpJobs: Builder = (feeds, ctx) =>
  ctx.scopeAll ? jobsAcross(feeds, ctx) : jobsOne(feeds.corpJobs, ctx);

const J = 'overview.widgets.corpJobs.chart';

function installers(facts: readonly JobFacts[], t: Translate): JobOwner[] {
  const byKey = new Map<string, JobFacts[]>();
  for (const f of facts) {
    const key = `${f.corp?.ticker ?? ''}:${f.job.installer_id}`;
    byKey.set(key, [...(byKey.get(key) ?? []), f]);
  }
  return [...byKey].map(([key, mine]) => {
    const ready = mine.filter((f) => f.done).length;
    const running = mine.length - ready;
    const corp = mine[0]!.corp;
    return {
      key,
      name: mine[0]!.installer,
      jobs: mine.map((f) => f.job),
      running: running > 0,
      detail: [
        corp?.ticker,
        ready === 0
          ? t(`${J}.lanes.running`, { count: running })
          : running === 0
            ? t(`${J}.lanes.ready`, { count: ready })
            : t(`${J}.lanes.readyOf`, { ready, count: mine.length }),
      ]
        .filter(Boolean)
        .join(' · '),
      poolDetail: (pool, jobs) =>
        jobs.length === 0 ? null : t(`${J}.lanes.pool`, { pool, count: jobs.length }),
    };
  });
}

function jobsCharts(
  facts: readonly JobFacts[],
  left: (f: JobFacts) => string,
  { t, now, zone }: Pick<BuildContext, 't' | 'now' | 'zone'>
) {
  const ready = facts.filter((f) => f.done).length;
  const labels = new Map(facts.map((f) => [f.job.job_id, f.label]));
  const clock = {
    t,
    now,
    zone,
    jobLabel: (job: { job_id: number }) => labels.get(job.job_id) ?? '',
  };
  const bars = jobBars(
    t,
    facts.map((f) => ({
      key: String(f.job.job_id),
      label: f.label,
      done: f.done,
      progress: f.done ? 1 : elapsedShare(Date.parse(f.job.start_date), f.endMs, now),
      when: f.done ? t('overview.board.ready') : left(f),
    }))
  );
  const own = industryJobCharts({
    ...clock,
    jobs: facts.map((f) => f.job),
    pools: undefined,
    bars,
  });
  const owners = installers(facts, t);
  const lanes = (size: 'L' | 'F') =>
    owners.length > 1
      ? ownerLanes(clock, owners, size, {
          note: t(`${J}.lanes.note`),
          notePools: t(`${J}.lanes.notePools`),
          moreLanes: (count) => t(`${J}.lanes.more`, { count }),
          shown: (count) => t(`${J}.lanes.shown`, { count }),
        })
      : own?.[size];
  return sizeLadder({
    S: jobStateStack(t, { running: facts.length - ready, ready }),
    M: own?.M,
    L: lanes('L'),
    F: lanes('F'),
  });
}

function jobsView(
  facts: readonly JobFacts[],
  feed: FeedState<unknown> | undefined,
  age: { fetchedAt: Date | null; fromCache: boolean },
  ctx: Pick<BuildContext, 't' | 'now' | 'zone'>
): KindView {
  const { t, now } = ctx;
  const named = facts.some((f) => f.corp !== undefined);
  const ready = facts.filter((f) => f.done);
  const running = facts.filter((f) => !f.done);
  const next = running[0];
  const left = (f: JobFacts) => {
    const remainingMs = f.endMs - now;
    return remainingMs < CORP_CACHE_WINDOW_MS
      ? t('corp.board.underCacheWindow')
      : formatCountdown(remainingMs / 1000);
  };

  const secondary: NumberSecondary | undefined =
    ready.length > 0
      ? { text: t('overview.widgets.corpJobs.ready', { count: ready.length }) }
      : next
        ? {
            text: t('overview.widgets.corpJobs.next', {
              name: next.label,
              duration: left(next),
            }),
          }
        : undefined;

  const endsCell = (f: JobFacts): TableCell => {
    if (f.done) return t('overview.board.ready');
    const text = left(f);
    const share = elapsedShare(Date.parse(f.job.start_date), f.endMs, now);
    const bar = share === null ? undefined : fractionBar(share, 1);
    return bar === undefined ? text : { text, bar };
  };
  const progressText = (f: JobFacts): string => {
    if (f.done) return '100%';
    const share = elapsedShare(Date.parse(f.job.start_date), f.endMs, now);
    return share === null ? UNKNOWN : `${Math.floor(share * 100)}%`;
  };
  const activityOf = (job: CorporationIndustryJob) =>
    t(activityI18nKey(job.activity_id), { id: job.activity_id });

  const detailOf = (f: JobFacts): RowDetailModel => ({
    title: f.label,
    facts: [
      { label: t('overview.widgets.corpJobs.col.activity'), value: activityOf(f.job) },
      ...(f.corp ? [{ label: t('overview.widgets.corpJobs.col.corp'), value: f.corp.name }] : []),
      { label: t('overview.widgets.corpJobs.col.installer'), value: f.installer },
      {
        label: t('overview.widgets.corpJobs.col.ends'),
        value: f.done ? t('overview.board.ready') : left(f),
      },
    ],
  });

  const table: TableModel = {
    columns: [
      { key: 'product', label: t('overview.widgets.corpJobs.col.product'), priority: 0 },
      ...(named
        ? [{ key: 'corp', label: t('overview.widgets.corpJobs.col.corp'), priority: 4 }]
        : []),
      { key: 'ends', label: t('overview.widgets.corpJobs.col.ends'), align: 'end', priority: 1 },
      {
        key: 'installer',
        label: t('overview.widgets.corpJobs.col.installer'),
        priority: 2,
        hideNarrow: true,
      },
      {
        key: 'activity',
        label: t('overview.widgets.corpJobs.col.activity'),
        priority: 3,
        hideNarrow: true,
      },
      {
        key: 'progress',
        label: t('overview.widgets.corpJobs.col.progress'),
        align: 'end',
        priority: 5,
      },
    ],
    rows: facts.map((f): TableRowModel => ({
      key: String(f.job.job_id),
      cells: [
        f.label,
        ...(named ? [f.corp ? corpCell(f.corp) : UNKNOWN] : []),
        endsCell(f),
        f.installer,
        activityOf(f.job),
        progressText(f),
      ],
      tone: f.tone,
      detail: detailOf(f),
    })),
  };
  const beside = besideTable(table, { omit: ['ends'], fitWidth: true });
  const chart =
    hbarsFromRows(
      t,
      facts.map((f) => {
        const seconds = f.done ? 0 : (f.endMs - now) / 1000;
        return {
          key: String(f.job.job_id),
          label: f.label,
          value: seconds,
          text: f.done ? t('overview.board.ready') : left(f),
          color: f.done ? ('warning' as const) : ('accent' as const),
        };
      }),
      t('overview.widgets.corpJobs.chartNote')
    ) ?? undefined;
  const charts = jobsCharts(facts, left, ctx);
  return {
    ...blank(null, statusOf(feed, { isEmpty: facts.length === 0 })),
    fetchedAt: age.fetchedAt,
    fromCache: age.fromCache,
    number: {
      value: count(running.length),
      unit: t('overview.widgets.corpJobs.unit'),
      secondary,
      tone: worstSeverity(facts.map((f) => f.tone)),
    },
    rows: facts.map((f) => ({
      key: String(f.job.job_id),
      title: f.label,
      detail: f.corp ? `${f.corp.ticker} · ${activityOf(f.job)}` : activityOf(f.job),
      value: f.done ? t('overview.board.ready') : left(f),
      tone: f.tone,
    })),
    table,
    chartTables: besideNarrow({ chart, charts }, { L: beside, F: beside }),
    summary: t('overview.widgets.corpJobs.summary', {
      running: running.length,
      ready: ready.length,
    }),
    chart,
    charts,
  };
}
