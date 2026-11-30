import type { ComponentType } from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { composeStories, setProjectAnnotations } from '@storybook/react-vite';
import * as preview from '../../../../.storybook/preview';
import type { KindView, TableCell, TableModel } from './data/types';
import type { WidgetSize } from './kinds';
import type { ChartLayout } from './charts/sizing';
import type { ChartModel } from './charts/types';
import { visibleColumns } from './tableModel';
import { allKindIds, ensureBuilders } from './data/models';
import * as bulletStories from './BulletWidgets.stories';
import * as comingUpStories from './ComingUpWidget.stories';
import * as corpClocksStories from './CorpClocksWidgets.stories';
import * as corpMoneyStories from './CorpMoneyWidgets.stories';
import * as corpOpsStories from './CorpOpsWidgets.stories';
import * as industryStories from './IndustryWidget.stories';
import * as killsStories from './KillsWidget.stories';
import * as marketStories from './MarketWidgets.stories';
import * as moneyStories from './MoneyWidgets.stories';
import * as planetaryStories from './PlanetaryWidget.stories';
import * as routeSafetyStories from './RouteSafetyWidget.stories';
import * as structureStories from './StructuresWidget.stories';
import * as timerStories from './TimerWidgets.stories';
import * as trainingStories from './TrainingWidget.stories';

const seen = vi.hoisted(() => [] as { view: KindView; size: WidgetSize; layout: ChartLayout }[]);

vi.mock('./charts/sizing', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./charts/sizing')>();
  return {
    ...actual,
    chartLayout: (view: KindView, size: WidgetSize, phone: boolean) => {
      const layout = actual.chartLayout(view, size, phone);
      if (layout && !phone) seen.push({ view, size, layout });
      return layout;
    },
  };
});

setProjectAnnotations(preview.default);

const textOf = (cell: TableCell | undefined): string =>
  cell === undefined ? '' : typeof cell === 'string' ? cell : cell.text;

interface PrintedRow {
  label: string;
  printed: string[];
}

function printedRows(chart: ChartModel): PrintedRow[] | null {
  const rows = (list: readonly { label: string; text?: string; cells?: string[] }[]) =>
    list.map((row) => ({ label: row.label, printed: [row.text ?? '', ...(row.cells ?? [])] }));
  switch (chart.kind) {
    case 'hbars':
    case 'bullet':
    case 'spark':
    case 'gantt':
    case 'stackRows':
      return rows(chart.rows);
    case 'treemap':
      return rows(chart.items);
    case 'waterfall':
      return rows([...(chart.start ? [chart.start] : []), ...chart.steps, chart.end]);
    case 'pair': {
      const parts = [printedRows(chart.first), printedRows(chart.second)].flatMap((p) => p ?? []);
      return parts.length > 0 ? parts : null;
    }
    default:
      return null;
  }
}

function besideRepeatsChart(chart: ChartModel, table: TableModel, columnsSize: WidgetSize) {
  const printed = printedRows(chart);
  if (printed === null || printed.length === 0) return false;
  const shown = visibleColumns(table.columns, columnsSize)
    .filter((c, i) => i === 0 || c.key !== ACROSS_COLUMN)
    .map((c) => table.columns.indexOf(c));
  const [first, ...rest] = shown;
  if (first === undefined || rest.length === 0) return false;
  return printed.every(({ label, printed: texts }) => {
    const row = table.rows.find((r) => textOf(r.cells[first]) === label);
    return row !== undefined && rest.every((i) => texts.includes(textOf(row.cells[i])));
  });
}

const ACROSS_COLUMN = 'corp';

const DIFFERENT_GRAIN = new Set<string>([]);

const MODULES: Record<string, Parameters<typeof composeStories>[0]> = {
  Money: moneyStories,
  Market: marketStories,
  CorpMoney: corpMoneyStories,
  CorpClocks: corpClocksStories,
  Bullets: bulletStories,
  Structures: structureStories,
  CorpOps: corpOpsStories,
  Kills: killsStories,
  Industry: industryStories,
  Planetary: planetaryStories,
  ComingUp: comingUpStories,
  Training: trainingStories,
  RouteSafety: routeSafetyStories,
  Timers: timerStories,
};

const STORIES: (readonly [string, ComponentType])[] = Object.entries(MODULES).flatMap(
  ([label, stories]) =>
    Object.entries(composeStories(stories)).map(
      ([name, Story]) => [`${label}/${name}`, Story as unknown as ComponentType] as const
    )
);

function tablesOf(Story: (typeof STORIES)[number][1]) {
  seen.length = 0;
  render(<Story />);
  const out = seen.filter((s) => s.layout.placement !== null);
  cleanup();
  return out;
}

const besideOf = (Story: (typeof STORIES)[number][1]) =>
  tablesOf(Story).filter((s) => s.layout.placement === 'beside');

const keysBeside = (Story: (typeof STORIES)[number][1]) => {
  const bySize = new Map<WidgetSize, string[]>();
  for (const { size, layout } of besideOf(Story)) {
    bySize.set(
      size,
      visibleColumns(layout.table!.columns, layout.columnsSize).map((c) => c.key)
    );
  }
  return Object.fromEntries(bySize);
};

const story = (name: string) => {
  const found = STORIES.filter(([key]) => key === name || key.endsWith(`/${name}`));
  if (found.length !== 1) throw new Error(`no single story ${name}`);
  return found[0]![1];
};

beforeEach(() => {
  seen.length = 0;
});

beforeAll(() => ensureBuilders(allKindIds()));

describe('the rule: a table beside a chart says what the chart does not', () => {
  it('catches a table that only repeats the bars’ labels and figures', () => {
    const chart: ChartModel = {
      kind: 'hbars',
      summary: '',
      rows: [
        { key: 'a', label: 'Sisters of EVE', share: 1, text: '412K' },
        { key: 'b', label: 'Federal Navy', share: 0.4, text: '186K' },
      ],
    };
    const table: TableModel = {
      columns: [
        { key: 'corp', label: 'Corporation', priority: 0 },
        { key: 'lp', label: 'LP', priority: 1 },
        { key: 'share', label: 'Share', priority: 2 },
      ],
      rows: [
        { key: 'a', cells: ['Sisters of EVE', '412K', '69%'] },
        { key: 'b', cells: ['Federal Navy', '186K', '31%'] },
      ],
    };
    expect(besideRepeatsChart(chart, table, 'S')).toBe(true);
    expect(besideRepeatsChart(chart, table, 'M')).toBe(false);
  });

  it('catches a table that only repeats a waterfall’s steps, and a step inside a pair', () => {
    const waterfall: ChartModel = {
      kind: 'waterfall',
      summary: '',
      steps: [{ key: 'b', label: 'Bounties', delta: 5, text: '+5M' }],
      end: { label: 'Net', value: 5, text: '+5M' },
    };
    const table: TableModel = {
      columns: [
        { key: 'group', label: 'Group', priority: 0 },
        { key: 'net', label: 'Net', priority: 1 },
      ],
      rows: [
        { key: 'b', cells: ['Bounties', '+5M'] },
        { key: 'n', cells: ['Net', '+5M'] },
      ],
    };
    expect(besideRepeatsChart(waterfall, table, 'M')).toBe(true);
    const pair = { kind: 'pair', summary: '', first: waterfall, second: waterfall } as ChartModel;
    expect(besideRepeatsChart(pair, table, 'F')).toBe(true);
  });

  it('ignores the corporation column added across corporations', () => {
    const chart: ChartModel = {
      kind: 'hbars',
      summary: '',
      rows: [{ key: 'a', label: 'Tower', share: 1, text: '3d' }],
    };
    const table: TableModel = {
      columns: [
        { key: 'name', label: 'Name', priority: 0 },
        { key: 'corp', label: 'Corp', priority: 1 },
        { key: 'left', label: 'Left', priority: 2 },
      ],
      rows: [{ key: 'a', cells: ['Tower', 'ABC', '3d'] }],
    };
    expect(besideRepeatsChart(chart, table, 'M')).toBe(true);
  });

  it.each(STORIES.filter(([name]) => !DIFFERENT_GRAIN.has(name)))(
    '%s never repeats its chart beside or below it',
    (_name, Story) => {
      const repeats = tablesOf(Story)
        .filter(({ layout }) => besideRepeatsChart(layout.chart, layout.table!, layout.columnsSize))
        .map(({ size }) => size);
      expect(repeats).toEqual([]);
    }
  );
});

describe('what each widget puts beside its chart', () => {
  it('LP Balances, Item prices and corp wallet divisions print their figures on the rows, no table', () => {
    expect(keysBeside(story('LpEverySize'))).toEqual({});
    expect(keysBeside(story('MarketTrendEverySize'))).toEqual({});
    expect(keysBeside(story('CorpWalletDivisionsEverySize'))).toEqual({});
  });

  it('Mining tax prints entries on its bullets and keeps no table beside', () => {
    expect(keysBeside(story('MiningTaxEverySize'))).toEqual({});
  });

  it('Price watch shows Now, Target and vs 90d beside the gap bullets', () => {
    expect(keysBeside(story('PriceWatchEverySize'))).toEqual({
      L: ['item', 'now', 'target', 'vs90d'],
      F: ['item', 'now', 'target', 'vs90d'],
    });
  });

  it('Market orders show price, expiry and ISK tied up beside the vs-best bullets', () => {
    expect(keysBeside(story('OrdersAllCharacters')).L).toEqual([
      'item',
      'price',
      'expires',
      'tiedUp',
    ]);
    expect(keysBeside(story('CorpOrdersEverySize')).L).toEqual([
      'item',
      'price',
      'expires',
      'issuedBy',
    ]);
  });

  it('Net worth at L shows share and change beside the layers it stacks', () => {
    expect(keysBeside(story('NetWorthEverySize')).L).toEqual(['layer', 'share', 'change']);
  });

  it('Mining yield shows share, units and its top miner beside the ISK treemap', () => {
    expect(keysBeside(story('MiningYieldAllCharacters')).L).toEqual([
      'ore',
      'share',
      'units',
      'miner',
    ]);
  });

  it('Corp assets shows its own lines to look at beside the treemap, not the stations again', () => {
    const beside = keysBeside(story('CorpAssetsEverySize'));
    for (const keys of Object.values(beside)) expect(keys[0]).toBe('line');
  });

  it('the wallet waterfall lists share of flow, net per day and entries beside and below, never the net or balances it draws', () => {
    const wallet = keysBeside(story('WalletEverySize'));
    expect(wallet.L).toEqual(['group', 'share', 'perDay', 'entries']);
    expect(keysBeside(story('CorpWalletFlowEverySize')).L).toEqual([
      'group',
      'share',
      'perDay',
      'vsPrevious',
    ]);
  });

  it('corp income shows ISK a day, change and entries beside the share bars', () => {
    expect(keysBeside(story('CorpWalletSourcesEverySize')).L).toEqual([
      'source',
      'perDay',
      'change',
      'entries',
    ]);
  });

  it('corp ops: jobs, mining and sovereignty add what their charts do not draw', () => {
    expect(keysBeside(story('CorpJobsEverySize')).L).toBeUndefined();
    expect(keysBeside(story('CorpMiningEverySize')).L).toEqual([
      'ore',
      'share',
      'units',
      'perUnit',
    ]);
    expect(keysBeside(story('CorpSovereigntyEverySize')).F).toEqual([
      'skyhook',
      'unsecured',
      'system',
    ]);
  });

  it('starbases and structures drop the fuel their bullets draw', () => {
    const towers = keysBeside(story('StarbasesEverySize')).L;
    expect(towers).toEqual(['tower', 'state', 'strontium', 'reinforced']);
    const structures = keysBeside(story('Structures/EverySize')).L;
    expect(structures).not.toContain('fuel');
  });
});
