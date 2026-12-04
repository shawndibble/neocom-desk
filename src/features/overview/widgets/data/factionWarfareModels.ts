import { sumFwBuckets } from '@/engine/character/factionWarfare';
import type { FactionWarfareWidgetData, FwWidgetRow } from '@/features/character/factionWarfare';
import { formatNumber } from '@/lib/numberLocale';
import { formatDateOnly } from '@/lib/timestamp';
import type { Translate } from '@/lib/translate';
import { blank, statusOf, UNKNOWN, type Builder } from './builderKit';
import { factionWarfareCharts } from './factionWarfareCharts';
import type { KindView, NumberModel, RowDetailModel, TableColumn, TableModel } from './types';
import { besideTable } from '../tableModel';

const k = (key: string) => `overview.widgets.factionWarfare.${key}`;

const FACT_COLUMNS = [
  'vpWeek',
  'killsWeek',
  'rank',
  'faction',
  'vpYesterday',
  'killsYesterday',
  'vpTotal',
  'killsTotal',
  'enlisted',
] as const;

type FactColumn = (typeof FACT_COLUMNS)[number];

const COLUMN_WIDTH: Record<FactColumn, number> = {
  vpWeek: 96,
  killsWeek: 88,
  rank: 88,
  faction: 108,
  vpYesterday: 96,
  killsYesterday: 96,
  vpTotal: 96,
  killsTotal: 88,
  enlisted: 96,
};

function rankText(t: Translate, row: FwWidgetRow): string {
  if (row.currentRank === null) return UNKNOWN;
  return row.highestRank === null
    ? t(k('rank'), { rank: row.currentRank })
    : t(k('rankBest'), { rank: row.currentRank, best: row.highestRank });
}

function enlistedText(row: FwWidgetRow): string {
  return row.enlistedOnMs === null ? UNKNOWN : formatDateOnly(new Date(row.enlistedOnMs), 'UTC');
}

function cellOf(t: Translate, row: FwWidgetRow, column: FactColumn): string {
  switch (column) {
    case 'vpWeek':
      return formatNumber(row.victoryPoints.lastWeek);
    case 'vpYesterday':
      return formatNumber(row.victoryPoints.yesterday);
    case 'vpTotal':
      return formatNumber(row.victoryPoints.total);
    case 'killsWeek':
      return formatNumber(row.kills.lastWeek);
    case 'killsYesterday':
      return formatNumber(row.kills.yesterday);
    case 'killsTotal':
      return formatNumber(row.kills.total);
    case 'rank':
      return rankText(t, row);
    case 'faction':
      return row.factionName ?? UNKNOWN;
    case 'enlisted':
      return enlistedText(row);
  }
}

function detailOf(t: Translate, row: FwWidgetRow): RowDetailModel {
  const fact = (label: string, value: string) => ({ label, value });
  return {
    title: row.characterName,
    status: row.factionName === null ? undefined : { badge: row.factionName, tone: 'neutral' },
    facts: [
      fact(t(k('col.rank')), rankText(t, row)),
      fact(t(k('col.enlisted')), enlistedText(row)),
      fact(t(k('detail.vpYesterday')), formatNumber(row.victoryPoints.yesterday)),
      fact(t(k('detail.vpWeek')), formatNumber(row.victoryPoints.lastWeek)),
      fact(t(k('detail.vpTotal')), formatNumber(row.victoryPoints.total)),
      fact(t(k('detail.killsYesterday')), formatNumber(row.kills.yesterday)),
      fact(t(k('detail.killsWeek')), formatNumber(row.kills.lastWeek)),
      fact(t(k('detail.killsTotal')), formatNumber(row.kills.total)),
    ],
  };
}

function tableOf(
  t: Translate,
  rows: readonly FwWidgetRow[],
  footer: string | undefined
): TableModel {
  const columns: TableColumn[] = [
    { key: 'character', label: t(k('col.character')), nameFloor: true, priority: 0, minWidth: 108 },
    ...FACT_COLUMNS.map((key, i): TableColumn => ({
      key,
      label: t(k(`col.${key}`)),
      align: key === 'faction' || key === 'enlisted' || key === 'rank' ? 'start' : 'end',
      priority: i + 1,
      minWidth: COLUMN_WIDTH[key],
    })),
  ];
  return {
    fitWidth: true,
    columns,
    rows: rows.map((row) => ({
      key: row.key,
      cells: [row.characterName, ...FACT_COLUMNS.map((column) => cellOf(t, row, column))],
      detail: detailOf(t, row),
    })),
    footer,
  };
}

function numberOf(
  t: Translate,
  rows: readonly FwWidgetRow[],
  footer: string | undefined
): NumberModel {
  const vp = sumFwBuckets(rows, 'victoryPoints');
  const kills = sumFwBuckets(rows, 'kills');
  const only = rows.length === 1 ? rows[0] : undefined;
  const rank = only ? rankText(t, only) : UNKNOWN;
  const notes = only
    ? [[only.factionName, rank === UNKNOWN ? null : rank].filter(Boolean).join(' · ')].filter(
        (note) => note.length > 0
      )
    : [
        rows
          .map((row) => `${row.characterName} ${formatNumber(row.victoryPoints.lastWeek)}`)
          .join(' · '),
      ];
  return {
    value: formatNumber(vp.lastWeek),
    unit: t(k('unit'), { count: vp.lastWeek }),
    secondary: {
      text: t(k('killsWeek'), { count: kills.lastWeek, kills: formatNumber(kills.lastWeek) }),
    },
    notes: footer ? [...notes, footer] : notes,
    tone: 'clear',
  };
}

export const factionWarfare: Builder = (feeds, { t, activeCharacterId, scopeAll }) => {
  const feed = feeds.factionWarfare;
  const data: FactionWarfareWidgetData | null = feed?.data ?? null;
  if (!data) return blank(null, statusOf(feed));
  const everyone = scopeAll || activeCharacterId === null;
  const inScope = data.characters.filter(
    (character) => everyone || character.characterId === activeCharacterId
  );
  const granted = inScope.filter((character) => character.status !== 'needsPermission');
  const missing = inScope.filter((character) => character.status === 'needsPermission');
  const read = granted.filter((character) => character.status !== 'failed');
  const ids = new Set(inScope.map((character) => character.characterId));
  const rows = data.rows.filter((row) => ids.has(row.characterId));
  const status = statusOf(feed, {
    needsPermission: granted.length === 0,
    isEmpty: rows.length === 0,
  });
  if (granted.length === 0) {
    const first = missing[0];
    return {
      ...blank(null, status),
      ...(everyone &&
        first && { grantCharacterId: first.characterId, grantCharacterName: first.name }),
    };
  }
  if (read.length === 0) return blank(null, { ...status, error: true, hasData: false });

  const unread = granted.length - read.length;
  const notEnlisted = read.filter((character) => character.status === 'notEnlisted').length;
  const footer =
    [
      notEnlisted > 0 && rows.length > 0 ? t(k('notEnlisted'), { count: notEnlisted }) : null,
      unread > 0 ? t(k('unread'), { count: unread }) : null,
    ]
      .filter(Boolean)
      .join(' ') || undefined;
  const base: KindView = {
    ...blank(null, status),
    fetchedAt: data.fetchedAt,
    fromCache: data.fromCache,
    headerMark:
      missing[0] === undefined
        ? undefined
        : {
            characterId: missing[0].characterId,
            characterName: missing[0].name,
            count: missing.length,
            permission: 'factionWarfare',
            why:
              missing.length > 1
                ? t(k('whyMarkSeveral'), { name: missing[0].name })
                : t(k('whyMark')),
          },
  };
  if (rows.length === 0) {
    return {
      ...base,
      emptyMessage: t(k('emptyMessage'), { count: read.length }),
      emptyHint: [t(k('emptyHint')), footer].filter(Boolean).join(' '),
    };
  }

  const showCharacter = everyone && rows.length > 1;
  const table = tableOf(t, rows, footer);
  return {
    ...base,
    number: numberOf(t, rows, footer),
    table,
    belowTables: {
      F: besideTable(table, {
        omit: ['vpWeek', 'vpYesterday', 'killsWeek', 'killsYesterday'],
        fitWidth: true,
      }),
    },
    charts: factionWarfareCharts(t, rows, showCharacter),
    summary: t(k('summary'), {
      vp: formatNumber(sumFwBuckets(rows, 'victoryPoints').lastWeek),
      kills: formatNumber(sumFwBuckets(rows, 'kills').lastWeek),
      count: rows.length,
    }),
  };
};
