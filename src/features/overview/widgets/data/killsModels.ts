import { formatIskCompact } from '@/lib/isk';
import { eveToday, rangeDates, type MiningYieldRange } from '@/engine/miningTax/yieldRange';
import { utcDay } from '@/engine/localDay';
import { DAY_MS } from '@/lib/age';
import { ageText, blank, count, joinNotes, statusOf, UNKNOWN, type Builder } from './builderKit';
import { killsCharts, killWhen } from './killsCharts';
import { topShipsTable } from './killsShips';
import { dayTitle } from './chartTips';
import type { KillmailEntry, KillmailNames } from './killmailFeed';
import type { RowDetailModel, TableCell, TableModel } from './types';
import type { Translate } from '@/lib/translate';

const D = 'overview.widgets.data';
const C = 'overview.widgets.chart';
const W = 'overview.widgets';

const KILLS_PATH = '/travel/pilot';
const KILLS_TABLE_ROWS = 25;
const KILLS_DAY_MS = DAY_MS;

export const kills: Builder = (feeds, { t, now, range, scopeAll, activeCharacterId }) => {
  const feed = feeds.kills;
  const data = feed?.data ?? null;
  if (!data) return blank(KILLS_PATH, statusOf(feed));
  const everyone = scopeAll || activeCharacterId === null;
  const failedHere = !everyone && data.failedIds.includes(activeCharacterId);
  const tracked = everyone || data.trackedIds.includes(activeCharacterId);
  const window = `${range}d` as MiningYieldRange;
  const today = eveToday(new Date(now));
  const days = rangeDates(window, today);
  const since = Date.parse(`${days[0]}T00:00:00Z`);
  const seen = new Set<number>();
  const inRange = data.entries.filter((entry) => {
    if (!everyone && entry.characterId !== activeCharacterId) return false;
    if (entry.timeMs < since || entry.timeMs > now || seen.has(entry.killmailId)) return false;
    seen.add(entry.killmailId);
    return true;
  });
  const base = {
    ...blank(
      KILLS_PATH,
      statusOf(failedHere ? { data, loading: false, error: true } : feed, {
        isEmpty: !failedHere && (!tracked || inRange.length === 0),
      })
    ),
    fetchedAt: data.fetchedAt,
  };
  if (inRange.length === 0) return base;

  const killCount = inRange.filter((entry) => entry.side === 'kill').length;
  const lossCount = inRange.length - killCount;
  const perDay = new Map<string, number>();
  const lossesPerDay = new Map<string, number>();
  for (const entry of inRange) {
    const day = utcDay(entry.timeMs);
    perDay.set(day, (perDay.get(day) ?? 0) + 1);
    if (entry.side === 'loss') lossesPerDay.set(day, (lossesPerDay.get(day) ?? 0) + 1);
  }
  const values = days.map((date) => perDay.get(date) ?? 0);
  const peak = Math.max(...values);

  const reaches = (everyone ? data.trackedIds : [activeCharacterId]).flatMap((id) => {
    const value = data.reach[id];
    return value === undefined || value === null ? [] : [value];
  });
  const reachesBackTo = reaches.length === 0 ? null : Math.max(...reaches);
  const covered =
    reachesBackTo !== null && reachesBackTo > since
      ? Math.max(1, Math.ceil((now - reachesBackTo) / KILLS_DAY_MS))
      : null;

  const unread =
    everyone && data.failedIds.length > 0
      ? t(`${C}.kills.unread`, { count: data.failedIds.length })
      : undefined;
  const summary = t(`${C}.kills.summary`, {
    count: inRange.length,
    kills: killCount,
    losses: lossCount,
    range,
    peak,
    days: values.join(', '),
  });
  const ships = topShipsTable(t, inRange, nameIn(data.typeNames));
  return {
    ...base,
    number: {
      value: count(inRange.length),
      unit: t(`${D}.kills.unit`, { count: inRange.length }),
      secondary: { text: t(`${D}.kills.secondary`, { kills: killCount, losses: lossCount }) },
      tone: 'clear',
    },
    rows: [],
    table: killmailTable(t, now, inRange.slice(0, KILLS_TABLE_ROWS), data),
    belowTables: ships && { F: ships },
    summary,
    charts: killsCharts({
      t,
      range,
      days,
      entries: inRange,
      listedRows: { L: KILLS_TABLE_ROWS, F: ships ? null : KILLS_TABLE_ROWS },
      partial: joinNotes(
        covered !== null && t(`${C}.kills.partly`, { count: range, covered }),
        unread
      ),
    }),
    chart: {
      kind: 'bars',
      values,
      max: t(`${C}.kills.max`, { count: peak }),
      xStart: t(`${C}.kills.xStart`, { count: range }),
      xEnd: t(`${C}.kills.xEnd`),
      tips: days.map((date, i) => ({
        title: dayTitle(date),
        rows: [
          {
            label: t(`${C}.tip.kills`),
            value: count(values[i]! - (lossesPerDay.get(date) ?? 0)),
            tone: 'good' as const,
          },
          {
            label: t(`${C}.tip.losses`),
            value: count(lossesPerDay.get(date) ?? 0),
            tone: 'bad' as const,
          },
        ],
      })),
      note: joinNotes(
        covered === null
          ? t(`${C}.kills.note`, { count: range })
          : t(`${C}.kills.noteCovered`, { count: range, covered }),
        unread
      ),
      summary,
    },
  };
};

export const nameIn = (names: ReadonlyMap<number, string>) => (id: number | null) =>
  id === null ? UNKNOWN : (names.get(id) ?? `#${id}`);

export function killmailTable(
  t: Translate,
  now: number,
  entries: readonly KillmailEntry[],
  names: KillmailNames
): TableModel {
  const shipName = nameIn(names.typeNames);
  const systemName = nameIn(names.systemNames);
  return {
    columns: [
      { key: 'ship', label: t(`${W}.kills.col.ship`), priority: 0 },
      { key: 'system', label: t(`${W}.kills.col.system`), priority: 2 },
      { key: 'value', label: t(`${W}.kills.col.value`), align: 'end', priority: 3 },
      { key: 'side', label: t(`${W}.kills.col.side`), priority: 1 },
      { key: 'when', label: t(`${W}.kills.col.when`), priority: 4 },
    ],
    rows: entries.map((entry) => {
      const cells: TableCell[] = [
        shipName(entry.shipTypeId),
        systemName(entry.systemId),
        entry.value === null
          ? UNKNOWN
          : { text: formatIskCompact(entry.value), iskAmount: entry.value },
        entry.side === 'loss'
          ? { text: t(`${W}.kills.side.loss`), tone: 'bad' }
          : { text: t(`${W}.kills.side.kill`), tone: 'good' },
        killWhen(entry.timeMs),
      ];
      const detail: RowDetailModel = {
        title: shipName(entry.shipTypeId),
        status:
          entry.side === 'loss'
            ? { badge: t(`${W}.kills.side.loss`), tone: 'danger' }
            : { badge: t(`${W}.kills.side.kill`), tone: 'success' },
        facts: [
          { label: t(`${W}.kills.col.system`), value: systemName(entry.systemId) },
          {
            label: t(`${W}.kills.col.value`),
            value: entry.value === null ? UNKNOWN : formatIskCompact(entry.value),
          },
          {
            label: t('overview.widgets.kills.detail.when'),
            value: ageText(t, now, entry.timeMs),
          },
          { label: t('overview.widgets.kills.detail.killmail'), value: `#${entry.killmailId}` },
        ],
        place:
          entry.systemId !== null && names.systemNames.has(entry.systemId)
            ? { systemId: entry.systemId, name: systemName(entry.systemId) }
            : undefined,
      };
      return { key: `${entry.killmailId}:${entry.side}`, cells, detail };
    }),
  };
}
