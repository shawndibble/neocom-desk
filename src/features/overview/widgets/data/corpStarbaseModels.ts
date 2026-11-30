import { fuelExpiresMs, towerChartRows } from './towerSources';
import { STARBASES, structureCharts } from './structureCharts';
import { worstSeverity, type DeadlineSeverity } from '@/engine/character/severity';
import { STARBASE_FUEL_WARNING_HOURS } from '@/engine/corp/starbases';
import { formatCountdown } from '@/lib/duration';
import { formatNumber } from '@/lib/numberLocale';
import { CORP_CACHE_WINDOW_MS } from '../../data/corpCards';
import {
  acrossCorporations,
  blank,
  corpUnreadable,
  count,
  detailToneOf,
  statusOf,
  UNKNOWN,
  type Builder,
} from './builderKit';
import type { CorpStarbaseRow } from './corpFeeds';
import type { NumberSecondary, RowDetailModel, TableModel, TableRowModel } from './types';
import { besideTable } from '../tableModel';
import { besideNarrow } from '../charts/sizing';
import type { Translate } from '@/lib/translate';
import { HOUR_MS } from '@/lib/age';

const W = 'overview.widgets.corpStarbases';
const KNOWN_STATES = new Set(['offline', 'online', 'onlining', 'reinforced', 'unanchoring']);

export { toBoardStarbases, toStructureSources } from './towerSources';

interface Tower {
  row: CorpStarbaseRow;
  system: string;
  type: string;
  expiresMs: number | null;
  tone: DeadlineSeverity;
}

function untilText(t: Translate, remainingMs: number): string {
  if (remainingMs <= 0) return t('corp.board.dry');
  return remainingMs < CORP_CACHE_WINDOW_MS
    ? t('corp.board.underCacheWindow')
    : formatCountdown(remainingMs / 1000);
}

function fuelTone(remainingMs: number | null): DeadlineSeverity {
  if (remainingMs === null) return 'clear';
  if (remainingMs <= 0) return 'critical';
  return remainingMs < STARBASE_FUEL_WARNING_HOURS * HOUR_MS ? 'warning' : 'clear';
}

export const corpStarbases: Builder = (feeds, { t, now, zone, scopeAll }) => {
  const feed = scopeAll ? feeds.corpStarbasesAll : feeds.corpStarbases;
  const data = feed?.data ?? null;
  if (!data) return blank(null, statusOf(feed));
  if (!data.readable) return corpUnreadable(null, feed, data.needsReauth, t);

  const readAtMs = data.fetchedAt?.getTime() ?? now;
  const towers = data.starbases
    .map((row): Tower => {
      const expiresMs = fuelExpiresMs(row, readAtMs);
      const remainingMs = expiresMs === null ? null : expiresMs - now;
      return {
        row,
        system: data.systemNames.get(row.systemId) ?? UNKNOWN,
        type: data.typeNames.get(row.typeId) ?? `#${row.typeId}`,
        expiresMs,
        tone: worstSeverity([
          fuelTone(remainingMs),
          row.state === 'reinforced' ? 'warning' : 'clear',
        ]),
      };
    })
    .sort(
      (a, b) =>
        (a.expiresMs ?? Infinity) - (b.expiresMs ?? Infinity) ||
        a.system.localeCompare(b.system) ||
        a.type.localeCompare(b.type) ||
        a.row.starbaseId - b.row.starbaseId
    );

  const lowest = towers.find((tower) => tower.expiresMs !== null);
  const secondary: NumberSecondary | undefined = lowest
    ? {
        text: t(`${W}.lowest`, {
          name: lowest.system,
          duration: untilText(t, (lowest.expiresMs ?? now) - now),
        }),
      }
    : undefined;

  const stateText = (state: string) =>
    KNOWN_STATES.has(state) ? t(`${W}.state.${state}`) : state.replace(/_/g, ' ');
  const fuelText = (tower: Tower): string => {
    const { bay } = tower.row;
    if (bay === null) return UNKNOWN;
    const blocks = formatNumber(bay.fuelBlocks);
    return tower.expiresMs === null
      ? blocks
      : t(`${W}.fuelCell`, { blocks, duration: untilText(t, tower.expiresMs - now) });
  };
  const strontiumText = (tower: Tower) =>
    tower.row.bay === null ? UNKNOWN : formatNumber(tower.row.bay.strontium);
  const reinforceText = (tower: Tower) => {
    const until = tower.row.reinforcedUntilMs;
    if (until === null) return UNKNOWN;
    return until <= now ? t(`${W}.reinforceEnded`) : untilText(t, until - now);
  };

  const detailOf = (tower: Tower): RowDetailModel => {
    const { row } = tower;
    return {
      title: tower.type,
      status: { badge: stateText(row.state), tone: detailToneOf(tower.tone) },
      facts: [
        { label: t(`${W}.col.system`), value: tower.system },
        { label: t(`${W}.col.fuel`), value: fuelText(tower) },
        { label: t(`${W}.col.strontium`), value: strontiumText(tower) },
        { label: t(`${W}.col.reinforced`), value: reinforceText(tower) },
      ],
      place: data.systemNames.has(row.systemId)
        ? { systemId: row.systemId, name: tower.system }
        : undefined,
    };
  };

  const lowFuel = towers.filter(
    (tower) => tower.expiresMs !== null && fuelTone(tower.expiresMs - now) !== 'clear'
  ).length;

  const table: TableModel = {
    columns: [
      { key: 'tower', label: t(`${W}.col.tower`), priority: 0 },
      { key: 'system', label: t(`${W}.col.system`), priority: 1 },
      { key: 'state', label: t(`${W}.col.state`), priority: 2, hideNarrow: true },
      { key: 'fuel', label: t(`${W}.col.fuel`), align: 'end', priority: 1 },
      {
        key: 'strontium',
        label: t(`${W}.col.strontium`),
        align: 'end',
        priority: 3,
        hideNarrow: true,
      },
      {
        key: 'reinforced',
        label: t(`${W}.col.reinforced`),
        align: 'end',
        priority: 2,
        hideNarrow: true,
      },
    ],
    rows: towers.map((tower): TableRowModel => ({
      key: String(tower.row.starbaseId),
      cells: [
        tower.type,
        tower.system,
        stateText(tower.row.state),
        fuelText(tower),
        strontiumText(tower),
        reinforceText(tower),
      ],
      tone: tower.tone,
      detail: detailOf(tower),
    })),
  };
  const trimmed = besideTable(table, { omit: ['system', 'fuel'], fitWidth: true });
  const beside: TableModel = {
    ...trimmed,
    rows: trimmed.rows.map((row, i) => ({
      ...row,
      cells: [
        towers[i]!.system === UNKNOWN
          ? towers[i]!.type
          : `${towers[i]!.system} · ${towers[i]!.type}`,
        ...row.cells.slice(1),
      ],
    })),
  };
  const charts = structureCharts({ t, now, zone, rows: towerChartRows(data, now) }, STARBASES);

  return acrossCorporations(
    {
      ...blank(null, statusOf(feed, { isEmpty: towers.length === 0 })),
      fetchedAt: data.fetchedAt,
      fromCache: data.fromCache,
      number: {
        value: count(towers.length),
        unit: t(`${W}.unit`),
        secondary,
        notes:
          lowFuel > 0
            ? [t(`${W}.lowFuel`, { count: lowFuel, hours: STARBASE_FUEL_WARNING_HOURS })]
            : undefined,
        tone: worstSeverity(towers.map((tower) => tower.tone)),
      },
      rows: towers.map((tower) => ({
        key: String(tower.row.starbaseId),
        title: tower.system,
        detail: `${tower.type} · ${stateText(tower.row.state)}`,
        value: fuelText(tower),
        tone: tower.tone,
      })),
      table,
      chartTables: besideNarrow({ charts }, { L: beside, F: beside }),
      summary: t(`${W}.summary`, { count: towers.length, low: lowFuel }),
      charts,
    },
    data,
    t
  );
};
