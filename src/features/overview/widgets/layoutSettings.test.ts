import { describe, expect, it } from 'vitest';
import { getKind } from './kinds';
import {
  setCalendarEvents,
  setCampaignFaction,
  setColumns,
  setHiddenKinds,
  setHiddenLayers,
  setPlexPer30Days,
  setProfitSource,
  setRaidsRadius,
  setRaidsWhere,
  setRowsPerPage,
  setShow,
  setTrendHubs,
  setTrendItems,
  setWidgetSetting,
  type OverviewLayout,
  type Widget,
  type WidgetSettingKey,
} from './layout';
import { parseLayout } from './layoutStore';

type Setter = (layout: OverviewLayout, id: string, value: never) => OverviewLayout;

const VIA = ['its setter', 'setWidgetSetting'] as const;

const through = <C extends { key: string; set: Setter }>(cases: C[]) =>
  cases.flatMap((c) =>
    VIA.map((via) => ({
      ...c,
      via,
      set: (via === 'its setter'
        ? c.set
        : (layout, id, value) =>
            setWidgetSetting(layout, id, c.key as WidgetSettingKey, value)) as Setter,
    }))
  );

const fresh = (kind: string, extra: Record<string, unknown> = {}): Widget => {
  const def = getKind(kind);
  const base = def
    ? {
        size: def.defaultSize,
        view: def.defaultView,
        ...(def.hasRange ? { range: def.defaultRange } : {}),
      }
    : { size: 'S', view: 'number' };
  return { id: 'a', kind, scope: 'header', ...base, ...extra } as Widget;
};

const layoutOf = (...widgets: Widget[]): OverviewLayout => ({ version: 1, widgets });

const parsed = (kind: string, extra: Record<string, unknown>) =>
  parseLayout({ version: 1, widgets: [fresh(kind, extra)] })!.widgets[0];

const keysOf = (l: OverviewLayout) => Object.keys(l.widgets[0]).sort();

interface SetCase {
  key: string;
  set: Setter;
  kind: string;
  without: string | null;
  value: unknown;
  stored: unknown;
  fallback: unknown;
  junk: unknown;
}

const SCALARS: SetCase[] = [
  {
    key: 'rowsPerPage',
    set: setRowsPerPage as Setter,
    kind: 'orders',
    without: null,
    value: 25,
    stored: 25,
    fallback: 10,
    junk: 7,
  },
  {
    key: 'plexPer30Days',
    set: setPlexPer30Days as Setter,
    kind: 'omega',
    without: 'orders',
    value: 1200,
    stored: 1200,
    fallback: 500,
    junk: 5001,
  },
  {
    key: 'calendarEvents',
    set: setCalendarEvents as Setter,
    kind: 'comingUp',
    without: 'orders',
    value: 'all',
    stored: 'all',
    fallback: 'committed',
    junk: 'everything',
  },
  {
    key: 'raidsWhere',
    set: setRaidsWhere as Setter,
    kind: 'sovRaids',
    without: 'orders',
    value: 'near',
    stored: 'near',
    fallback: 'alliance',
    junk: 'everywhere',
  },
  {
    key: 'raidsRadius',
    set: setRaidsRadius as Setter,
    kind: 'sovRaids',
    without: 'orders',
    value: 15,
    stored: 15,
    fallback: 8,
    junk: 7,
  },
  {
    key: 'campaignFaction',
    set: setCampaignFaction as Setter,
    kind: 'militaryCampaigns',
    without: 'orders',
    value: 'gallente',
    stored: 'gallente',
    fallback: 'all',
    junk: 'jove',
  },
  {
    key: 'show',
    set: setShow as Setter,
    kind: 'wallet',
    without: 'orders',
    value: 'flow',
    stored: 'flow',
    fallback: 'balance',
    junk: 'divisions',
  },
];

interface ListCase {
  key: string;
  set: Setter;
  kind: string;
  without: string | null;
  value: unknown;
  stored: unknown;
  other: unknown;
  junk: unknown;
}

const LISTS: ListCase[] = [
  {
    key: 'hiddenKinds',
    set: setHiddenKinds as Setter,
    kind: 'comingUp',
    without: 'orders',
    value: ['planetExtraction', 'nope', 'skillTraining', 'skillTraining'],
    stored: ['skillTraining', 'planetExtraction'],
    other: ['industryJob'],
    junk: ['nope'],
  },
  {
    key: 'hiddenLayers',
    set: setHiddenLayers as Setter,
    kind: 'netWorth',
    without: 'orders',
    value: ['assets', 'nope', 'assets'],
    stored: ['assets'],
    other: ['escrow'],
    junk: ['nope'],
  },
  {
    key: 'trendItems',
    set: setTrendItems as Setter,
    kind: 'marketTrend',
    without: 'wallet',
    value: [34, 34, 35, 36, 37, 38, 39, 40],
    stored: [34, 35, 36, 37, 38, 39],
    other: [35],
    junk: ['x', -1, 1.5],
  },
  {
    key: 'trendHubs',
    set: setTrendHubs as Setter,
    kind: 'marketTrend',
    without: 'wallet',
    value: ['jita', 'nowhere', 'amarr', 'rens', 'hek'],
    stored: ['jita', 'amarr', 'rens'],
    other: ['hek'],
    junk: ['nowhere'],
  },
  {
    key: 'columns',
    set: setColumns as Setter,
    kind: 'orders',
    without: null,
    value: ['price', 'qty', 'price', 'bad key!', 3],
    stored: ['price', 'qty'],
    other: ['name'],
    junk: [3, 'bad key!'],
  },
];

describe('every scalar widget setting, through its setter', () => {
  describe.each(through(SCALARS))('$key through $via', (c) => {
    const empty = layoutOf(fresh(c.kind));

    it('stores a value that is not the default', () => {
      expect(c.set(empty, 'a', c.value as never).widgets[0]).toStrictEqual(
        fresh(c.kind, { [c.key]: c.stored })
      );
    });

    it('drops the field when the value goes back to the default', () => {
      const back = c.set(c.set(empty, 'a', c.value as never), 'a', c.fallback as never);
      expect(back.widgets[0]).toStrictEqual(fresh(c.kind));
      expect(keysOf(back)).toStrictEqual(keysOf(empty));
    });

    it('returns the very same layout for the default, the stored value or an unknown widget', () => {
      const set = c.set(empty, 'a', c.value as never);
      expect(c.set(empty, 'a', c.fallback as never)).toBe(empty);
      expect(c.set(set, 'a', c.value as never)).toBe(set);
      expect(c.set(empty, 'missing', c.value as never)).toBe(empty);
    });

    it('ignores a value the setting does not offer', () => {
      expect(c.set(empty, 'a', c.junk as never)).toBe(empty);
    });

    it('applies only where the kind has the setting (rowsPerPage and columns are ungated)', () => {
      const mystery = layoutOf(fresh('quantumMail'));
      if (c.without === null) {
        expect(c.set(mystery, 'a', c.value as never).widgets[0]).toStrictEqual(
          fresh('quantumMail', { [c.key]: c.stored })
        );
        return;
      }
      const without = layoutOf(fresh(c.without));
      expect(c.set(without, 'a', c.value as never)).toBe(without);
      expect(c.set(mystery, 'a', c.value as never)).toBe(mystery);
    });
  });
});

describe('every list widget setting, through its setter', () => {
  describe.each(through(LISTS))('$key through $via', (c) => {
    const empty = layoutOf(fresh(c.kind));

    it('stores the cleaned list', () => {
      expect(c.set(empty, 'a', c.value as never).widgets[0]).toStrictEqual(
        fresh(c.kind, { [c.key]: c.stored })
      );
    });

    it('drops the field on an empty list or one with nothing valid in it', () => {
      const set = c.set(empty, 'a', c.value as never);
      for (const nothing of [[], c.junk, 'not a list', undefined]) {
        const cleared = c.set(set, 'a', nothing as never);
        expect(cleared.widgets[0]).toStrictEqual(fresh(c.kind));
        expect(keysOf(cleared)).toStrictEqual(keysOf(empty));
      }
    });

    it('returns the very same layout for the same list, no list, or an unknown widget', () => {
      const set = c.set(empty, 'a', c.value as never);
      expect(c.set(set, 'a', c.stored as never)).toBe(set);
      expect(c.set(empty, 'a', [] as never)).toBe(empty);
      expect(c.set(empty, 'a', c.junk as never)).toBe(empty);
      expect(c.set(empty, 'missing', c.value as never)).toBe(empty);
    });

    it('replaces one list by another', () => {
      const set = c.set(empty, 'a', c.value as never);
      expect(c.set(set, 'a', c.other as never).widgets[0]).toStrictEqual(
        fresh(c.kind, { [c.key]: c.other })
      );
    });

    it('applies only where the kind has the setting (rowsPerPage and columns are ungated)', () => {
      const mystery = layoutOf(fresh('quantumMail'));
      if (c.without === null) {
        expect(c.set(mystery, 'a', c.value as never).widgets[0]).toStrictEqual(
          fresh('quantumMail', { [c.key]: c.stored })
        );
        return;
      }
      const without = layoutOf(fresh(c.without));
      expect(c.set(without, 'a', c.value as never)).toBe(without);
      expect(c.set(mystery, 'a', c.value as never)).toBe(mystery);
    });
  });
});

describe('setting quirks the one table has to keep', () => {
  it('a stored default is not a change, so the field stays', () => {
    const rows = layoutOf(fresh('orders', { rowsPerPage: 10 }));
    expect(setRowsPerPage(rows, 'a', 10)).toBe(rows);
    const plan = layoutOf(fresh('omega', { plexPer30Days: 500 }));
    expect(setPlexPer30Days(plan, 'a', 500)).toBe(plan);
  });

  it('a stored default is dropped once another value replaces it and the default comes back', () => {
    const rows = layoutOf(fresh('orders', { rowsPerPage: 10 }));
    expect(setRowsPerPage(setRowsPerPage(rows, 'a', 5), 'a', 10).widgets[0]).toStrictEqual(
      fresh('orders')
    );
  });

  it('Profit Source stores every choice, Builds included, and reads absent as Builds', () => {
    const absent = layoutOf(fresh('profit'));
    expect(setProfitSource(absent, 'a', 'builds')).toBe(absent);
    const both = setProfitSource(absent, 'a', 'both');
    expect(both.widgets[0]).toStrictEqual(fresh('profit', { profitSource: 'both' }));
    const builds = setProfitSource(both, 'a', 'builds');
    expect(builds.widgets[0]).toStrictEqual(fresh('profit', { profitSource: 'builds' }));
    expect(setProfitSource(builds, 'a', 'builds')).toBe(builds);
    const wallet = layoutOf(fresh('wallet'));
    expect(setProfitSource(wallet, 'a', 'both')).toBe(wallet);
    expect(setProfitSource(absent, 'a', 'nonsense' as never)).toBe(absent);
  });

  it('hiding every net-worth layer clears the list, and is a no-op when none is hidden', () => {
    const all = ['isk', 'assets', 'escrow', 'sellOrders', 'contracts'];
    const none = layoutOf(fresh('netWorth'));
    expect(setHiddenLayers(none, 'a', all)).toBe(none);
    const some = setHiddenLayers(none, 'a', ['assets']);
    expect(setHiddenLayers(some, 'a', all).widgets[0]).toStrictEqual(fresh('netWorth'));
  });

  it('a Show must be one the kind has, and its first Show is the default', () => {
    const l = layoutOf(fresh('structures'), fresh('corpWallet', { id: 'b' }));
    expect(setShow(l, 'a', 'problems').widgets[0]).toStrictEqual(
      fresh('structures', { show: 'problems' })
    );
    expect(setShow(l, 'a', 'flow')).toBe(l);
    expect(setShow(l, 'b', 'sources').widgets[1]).toStrictEqual(
      fresh('corpWallet', { id: 'b', show: 'sources' })
    );
    expect(setShow(l, 'b', 'divisions')).toBe(l);
  });

  it('carries the widget’s other fields through untouched', () => {
    const l = layoutOf(fresh('sovRaids', { title: 'Mine', raidsRadius: 15 }));
    expect(setRaidsWhere(l, 'a', 'near').widgets[0]).toStrictEqual(
      fresh('sovRaids', { title: 'Mine', raidsRadius: 15, raidsWhere: 'near' })
    );
  });
});

interface ParseCase {
  key: string;
  kind: string;
  keeps: [unknown, unknown][];
  drops: unknown[];
  without: string | null;
  whenMissing?: Record<string, unknown>;
}

const PARSES: ParseCase[] = [
  {
    key: 'rowsPerPage',
    kind: 'orders',
    keeps: [
      [25, 25],
      [5, 5],
      [10, 10],
    ],
    drops: [7, '10', 0, null, true],
    without: null,
  },
  {
    key: 'plexPer30Days',
    kind: 'omega',
    keeps: [
      [1200, 1200],
      [1, 1],
      [5000, 5000],
      [500, 500],
    ],
    drops: [-3, 0, 1.5, '500', 5001, null],
    without: 'orders',
  },
  {
    key: 'calendarEvents',
    kind: 'comingUp',
    keeps: [['all', 'all']],
    drops: ['committed', 'everything', true, null],
    without: 'orders',
  },
  {
    key: 'hiddenKinds',
    kind: 'comingUp',
    keeps: [
      [['industryJob'], ['industryJob']],
      [
        ['planetExtraction', 'gone', 'skillTraining', 'skillTraining'],
        ['skillTraining', 'planetExtraction'],
      ],
    ],
    drops: [[], ['gone'], 'industryJob', null],
    without: 'orders',
  },
  {
    key: 'raidsWhere',
    kind: 'sovRaids',
    keeps: [['near', 'near']],
    drops: ['alliance', 'everywhere', true, null],
    without: 'orders',
  },
  {
    key: 'raidsRadius',
    kind: 'sovRaids',
    keeps: [
      [15, 15],
      [5, 5],
      [10, 10],
    ],
    drops: [8, 7, '15', null],
    without: 'orders',
  },
  {
    key: 'hiddenLayers',
    kind: 'netWorth',
    keeps: [
      [['assets'], ['assets']],
      [
        ['escrow', 'nope', 'assets', 'assets'],
        ['assets', 'escrow'],
      ],
    ],
    drops: [[], ['nope'], ['isk', 'assets', 'escrow', 'sellOrders', 'contracts'], 'assets'],
    without: 'orders',
  },
  {
    key: 'profitSource',
    kind: 'profit',
    keeps: [
      ['both', 'both'],
      ['builds', 'builds'],
      ['trading', 'trading'],
    ],
    drops: ['garbage', null, 3],
    without: 'wallet',
    whenMissing: { profitSource: 'builds' },
  },
  {
    key: 'campaignFaction',
    kind: 'militaryCampaigns',
    keeps: [
      ['gallente', 'gallente'],
      ['amarr', 'amarr'],
    ],
    drops: ['all', 'jove', 3, null],
    without: 'orders',
  },
  {
    key: 'trendItems',
    kind: 'marketTrend',
    keeps: [
      [
        [34, 34, 35, 36, 37, 38, 39, 40],
        [34, 35, 36, 37, 38, 39],
      ],
    ],
    drops: [[], ['x'], [-1, 1.5], 34, null],
    without: 'wallet',
  },
  {
    key: 'trendHubs',
    kind: 'marketTrend',
    keeps: [
      [
        ['jita', 'nowhere', 'amarr', 'rens', 'hek'],
        ['jita', 'amarr', 'rens'],
      ],
    ],
    drops: [[], ['nowhere'], 'jita', null],
    without: 'wallet',
  },
  {
    key: 'show',
    kind: 'wallet',
    keeps: [['flow', 'flow']],
    drops: ['balance', 'sources', 'nonsense', 3, null],
    without: 'orders',
  },
  {
    key: 'columns',
    kind: 'orders',
    keeps: [
      [
        ['price', 'qty', 'price', 3],
        ['price', 'qty'],
      ],
    ],
    drops: [[], [3, 'bad key!'], 'price', null],
    without: null,
  },
];

describe('parseLayout reads each stored setting', () => {
  describe.each(PARSES)('$key', (c) => {
    it('keeps, and cleans, what a kind with the setting stored', () => {
      for (const [raw, kept] of c.keeps) {
        expect(parsed(c.kind, { [c.key]: raw })).toStrictEqual(fresh(c.kind, { [c.key]: kept }));
      }
    });

    it('omits the field, leaving no undefined behind, for what it does not accept', () => {
      for (const raw of c.drops) {
        const out = parsed(c.kind, { [c.key]: raw });
        expect(out).toStrictEqual(fresh(c.kind, c.whenMissing));
        expect(Object.keys(out).includes(c.key)).toBe(c.whenMissing?.[c.key] !== undefined);
      }
    });

    it('reads a widget stored before the setting existed as it always read', () => {
      expect(parsed(c.kind, {})).toStrictEqual(fresh(c.kind, c.whenMissing));
    });

    it('drops it from a kind without the setting, and keeps it where the setting is ungated', () => {
      const [raw] = c.keeps[0];
      if (c.without === null) {
        expect(parsed('quantumMail', { [c.key]: raw })).toStrictEqual(
          fresh('quantumMail', { [c.key]: raw })
        );
        return;
      }
      expect(parsed(c.without, { [c.key]: raw })).toStrictEqual(fresh(c.without));
    });
  });
});

const EVERYTHING = {
  rowsPerPage: 25,
  plexPer30Days: 1200,
  calendarEvents: 'all',
  hiddenKinds: ['industryJob'],
  raidsWhere: 'near',
  raidsRadius: 15,
  hiddenLayers: ['assets'],
  profitSource: 'trading',
  campaignFaction: 'gallente',
  trendItems: [34, 35],
  trendHubs: ['jita'],
  show: 'problems',
  columns: ['price'],
};

describe('parseLayout on a widget that stored every setting', () => {
  const KEPT: Record<string, string[]> = {
    orders: ['rowsPerPage', 'columns'],
    omega: ['rowsPerPage', 'plexPer30Days', 'columns'],
    comingUp: ['rowsPerPage', 'calendarEvents', 'hiddenKinds', 'columns'],
    sovRaids: ['rowsPerPage', 'raidsWhere', 'raidsRadius', 'columns'],
    profit: ['rowsPerPage', 'profitSource', 'columns'],
    militaryCampaigns: ['rowsPerPage', 'campaignFaction', 'columns'],
    structures: ['rowsPerPage', 'show', 'columns'],
    marketTrend: ['rowsPerPage', 'trendItems', 'trendHubs', 'columns'],
    netWorth: ['rowsPerPage', 'hiddenLayers', 'columns'],
  };

  it.each(Object.keys(KEPT))('%s keeps only the settings it has', (kind) => {
    const keptFields = Object.fromEntries(
      KEPT[kind].map((key) => [key, EVERYTHING[key as keyof typeof EVERYTHING]])
    );
    expect(parsed(kind, EVERYTHING)).toStrictEqual(fresh(kind, keptFields));
  });

  it('leaves a kind this build does not know exactly as stored', () => {
    const odd = { ...EVERYTHING, raidsWhere: 'everywhere', rowsPerPage: 7 };
    expect(parsed('quantumMail', odd)).toStrictEqual(fresh('quantumMail', odd));
  });

  it('survives a JSON round trip unchanged, as a synced layout does', () => {
    const out = parsed('sovRaids', { raidsWhere: 'near', raidsRadius: 15, rowsPerPage: 25 });
    expect(JSON.parse(JSON.stringify(out))).toStrictEqual(out);
  });
});
