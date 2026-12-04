import { killTotalsAcross } from '@/engine/corp/acrossCorps';
import type { CorpLabel } from '@/features/corp/corpTicker';
import { formatEntityInfo } from '@/lib/entityInfo';
import { formatNumber } from '@/lib/numberLocale';
import type { Translate } from '@/lib/translate';
import { sum } from '@/engine/math';
import { eveToday, rangeDates } from '@/engine/miningTax/yieldRange';
import { DAY_MS } from '@/lib/age';
import type { PilotStats } from '@/lib/zkillboard';
import { blank, joinNotes, sizeLadder, statusOf, UNKNOWN, type Builder } from './builderKit';
import { iskEfficiencyRing, killsCharts } from './killsCharts';
import type { KillmailNames } from './killmailFeed';
import { killmailTable, nameIn } from './killsModels';
import { topShipsTable } from './killsShips';
import { corpCell } from './cellKit';
import { corpReads, flagPartlyFailed, oldestRead } from './corpAcrossKit';
import type { CorpKillmails, CorpKillmailsFeed, CorpKillsFeed } from './corpFeeds';
import type { BuildContext, Feeds, FeedState, KindView, TableModel } from './types';

const K = 'overview.widgets.corpKills';
const CHART_DAYS = 30;
const LISTED_KILLMAILS = 25;

const infoPath = (corporationId: number) =>
  `/corp?info=${formatEntityInfo({ kind: 'corporation', id: corporationId })}`;

const efficiencyText = (iskEfficiency: number | null) =>
  iskEfficiency === null ? UNKNOWN : `${formatNumber(Math.round(iskEfficiency * 100))}%`;

interface KillsRow {
  corporationId: number;
  corp?: CorpLabel;
  stats: { kills: number; losses: number; iskEfficiency: number | null } | null;
}

function killsTable(rows: readonly KillsRow[], t: Translate): TableModel {
  const named = rows.some((row) => row.corp !== undefined);
  return {
    columns: [
      ...(named ? [{ key: 'corp', label: t(`${K}.col.corp`), priority: 0 }] : []),
      { key: 'kills', label: t(`${K}.col.kills`), align: 'end', priority: 1 },
      { key: 'losses', label: t(`${K}.col.losses`), align: 'end', priority: 2 },
      { key: 'efficiency', label: t(`${K}.col.efficiency`), align: 'end', priority: 3 },
    ],
    rows: rows.map((row) => ({
      key: String(row.corporationId),
      to: infoPath(row.corporationId),
      cells: [
        ...(named ? [row.corp ? corpCell(row.corp) : UNKNOWN] : []),
        row.stats ? formatNumber(row.stats.kills) : UNKNOWN,
        row.stats ? formatNumber(row.stats.losses) : UNKNOWN,
        row.stats ? efficiencyText(row.stats.iskEfficiency) : UNKNOWN,
      ],
    })),
  };
}

function windowed(loaded: readonly CorpKillmails[], since: number, now: number) {
  const seen = new Set<string>();
  const entries = loaded
    .flatMap((read) => read.entries)
    .filter((entry) => {
      const key = `${entry.killmailId}:${entry.side}`;
      if (entry.timeMs < since || entry.timeMs > now || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => b.timeMs - a.timeMs);
  const names: KillmailNames = {
    typeNames: new Map(loaded.flatMap((read) => [...read.typeNames])),
    systemNames: new Map(loaded.flatMap((read) => [...read.systemNames])),
  };
  return { entries, names };
}

type MailsOf = (corporationId: number | null) => CorpKillmailsFeed | undefined;

function mailsLookup(feeds: Feeds, scopeAll: boolean): MailsOf {
  if (!scopeAll) {
    const own = feeds.corpKillmails?.data ?? undefined;
    return (corporationId) => (own && own.corporationId === corporationId ? own : undefined);
  }
  const byCorporation = new Map(
    (feeds.corpKillmailsAll?.data?.corporations ?? []).map((read) => [
      read.corporationId,
      read.feed,
    ])
  );
  return (corporationId) => (corporationId === null ? undefined : byCorporation.get(corporationId));
}

interface ChartRead {
  stats: PilotStats | null;
  mails: CorpKillmailsFeed | undefined;
}

function corpKillsCharts(
  reads: readonly ChartRead[],
  { t, now }: Pick<BuildContext, 't' | 'now'>
): Pick<KindView, 'charts' | 'belowTables'> {
  const answered = reads.flatMap((read) => (read.stats ? [read.stats] : []));
  const killed = sum(answered.map((stats) => stats.iskDestroyed));
  const lost = sum(answered.map((stats) => stats.iskLost));
  const ring = iskEfficiencyRing(t, killed, lost, t(`${K}.allTime`));
  const loaded = reads.flatMap((read) => (read.mails?.killmails ? [read.mails.killmails] : []));
  const unread = reads.filter((read) => read.mails?.failed != null).length;
  const days = rangeDates(`${CHART_DAYS}d`, eveToday(new Date(now)));
  const since = Date.parse(`${days[0]}T00:00:00Z`);
  const { entries, names } = windowed(loaded, since, now);
  if (entries.length === 0) {
    if (unread === 0) {
      const quietRing = iskEfficiencyRing(
        t,
        killed,
        lost,
        joinNotes(t(`${K}.allTime`), t('widgetCharts.corpKills.none', { count: CHART_DAYS }))
      );
      return { charts: sizeLadder({ S: quietRing, M: quietRing, L: quietRing, F: quietRing }) };
    }
    const failedRing = iskEfficiencyRing(
      t,
      killed,
      lost,
      joinNotes(t(`${K}.allTime`), t('widgetCharts.corpKills.failed'))
    );
    return { charts: sizeLadder({ S: ring, M: failedRing, L: failedRing, F: failedRing }) };
  }

  const reaches = loaded.flatMap((read) =>
    read.reachesBackTo === null ? [] : [read.reachesBackTo]
  );
  const reachesBackTo = reaches.length === 0 ? null : Math.max(...reaches);
  const covered =
    reachesBackTo !== null && reachesBackTo > since
      ? Math.max(1, Math.ceil((now - reachesBackTo) / DAY_MS))
      : null;
  const ships = topShipsTable(t, entries, nameIn(names.typeNames));
  const listed = killmailTable(t, now, entries.slice(0, LISTED_KILLMAILS), names);
  const charts = killsCharts({
    t,
    range: CHART_DAYS,
    days,
    entries,
    listedRows: { L: LISTED_KILLMAILS, F: ships ? null : LISTED_KILLMAILS },
    partial: joinNotes(
      covered !== null && t('widgetCharts.common.kills.partly', { count: CHART_DAYS, covered }),
      unread > 0 && t('widgetCharts.corpKills.unread', { count: unread })
    ),
  });
  return {
    charts: sizeLadder({ ...charts, S: ring }),
    belowTables: { L: listed, F: ships ?? listed },
  };
}

function killsAcross(feeds: Feeds, ctx: Pick<BuildContext, 't' | 'now'>): KindView {
  const { t } = ctx;
  const mailsOf = mailsLookup(feeds, true);
  const across = corpReads(feeds.corpKillsAll, null, t, (feed) => killsOne(feed, mailsOf, ctx));
  if ('view' in across) return across.view;
  const { reads, data } = across;
  const answered = reads.flatMap(({ feed }) => (feed.stats ? [feed.stats] : []));
  const status = statusOf(feeds.corpKillsAll, { isEmpty: answered.length === 0 });
  if (answered.length === 0) {
    const down = reads.every(({ feed }) => feed.failed !== null);
    return flagPartlyFailed(
      { ...blank(null, status), emptyMessage: t(down ? `${K}.unavailable` : `${K}.empty`) },
      data.partlyFailed
    );
  }
  const { kills, losses, iskEfficiency } = killTotalsAcross(answered);
  const efficiency = efficiencyText(iskEfficiency);
  return flagPartlyFailed(
    {
      ...blank(null, status),
      ...oldestRead(reads),
      number: {
        value: formatNumber(kills),
        unit: t(`${K}.unit`, { count: kills }),
        secondary: { text: t(`${K}.secondary`, { losses: formatNumber(losses), efficiency }) },
        notes: [t(`${K}.acrossCorps`, { count: reads.length }), t(`${K}.allTime`)],
        tone: 'clear',
      },
      table: killsTable(
        reads.map(({ corporationId, feed, label }) => ({
          corporationId,
          corp: label,
          stats: feed.stats,
        })),
        t
      ),
      summary: t(`${K}.summary`, {
        kills: formatNumber(kills),
        losses: formatNumber(losses),
        efficiency,
      }),
      ...corpKillsCharts(
        reads.map(({ corporationId, feed }) => ({
          stats: feed.stats,
          mails: mailsOf(corporationId),
        })),
        ctx
      ),
    },
    data.partlyFailed
  );
}

export const corpKills: Builder = (feeds, ctx) =>
  ctx.scopeAll
    ? killsAcross(feeds, ctx)
    : killsOne(feeds.corpKills, mailsLookup(feeds, false), ctx);

function killsOne(
  feed: FeedState<CorpKillsFeed> | undefined,
  mailsOf: MailsOf,
  ctx: Pick<BuildContext, 't' | 'now'>
): KindView {
  const { t } = ctx;
  const data = feed?.data ?? null;
  if (!data) return blank(null, statusOf(feed));
  const to = data.corporationId === null ? null : infoPath(data.corporationId);

  if (!data.readable) {
    const npc = data.corporationId !== null;
    return {
      ...blank(null, statusOf(feed, { isEmpty: true })),
      emptyMessage: t(npc ? `${K}.npc` : `${K}.unavailable`),
    };
  }
  if (data.failed !== null) {
    return {
      ...blank(to, statusOf(feed, { isEmpty: true })),
      emptyMessage: t(`${K}.unavailable`),
    };
  }
  if (data.stats === null) {
    return { ...blank(to, statusOf(feed, { isEmpty: true })), emptyMessage: t(`${K}.empty`) };
  }

  const { kills, losses, iskEfficiency } = data.stats;
  const efficiency = efficiencyText(iskEfficiency);
  return {
    ...blank(to, statusOf(feed)),
    fetchedAt: data.fetchedAt,
    fromCache: data.fromCache,
    number: {
      value: formatNumber(kills),
      unit: t(`${K}.unit`, { count: kills }),
      secondary: { text: t(`${K}.secondary`, { losses: formatNumber(losses), efficiency }) },
      notes: [t(`${K}.allTime`)],
      tone: 'clear',
    },
    ...(data.corporationId === null
      ? {}
      : { table: killsTable([{ corporationId: data.corporationId, stats: data.stats }], t) }),
    summary: t(`${K}.summary`, {
      kills: formatNumber(kills),
      losses: formatNumber(losses),
      efficiency,
    }),
    ...corpKillsCharts([{ stats: data.stats, mails: mailsOf(data.corporationId) }], ctx),
  };
}
