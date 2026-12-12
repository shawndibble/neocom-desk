import { createInstance, type i18n as I18n } from 'i18next';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { jumpTimerCharts } from '@/features/overview/widgets/data/jumpTimerCharts';
import { allKindIds, ensureBuilders } from '@/features/overview/widgets/data/models';
import type { Translate } from '@/lib/translate';
import en from './locales/en.json';
import {
  LAZY_SECTIONS,
  STARTUP_ROOTS,
  leafPaths,
  planLocaleSplit,
  referencedLeaves,
  staticImportClosure,
  type LocaleTree,
} from './localeSplit';

const drawn = vi.hoisted(() => [] as { story: string; kind: string; view: unknown }[]);
vi.mock('@/features/overview/widgets/Widget', () => ({
  Widget: ({ widget, previewView }: { widget: { kind: string }; previewView?: unknown }) => {
    drawn.push({ story: '', kind: widget.kind, view: previewView });
    return null;
  },
}));

const EN: LocaleTree = {
  common: { save: 'Save' },
  market: {
    title: 'Market',
    items_one: '{{count}} item',
    items_other: '{{count}} items',
    sortAsc: 'Ascending',
    sortDesc: 'Descending',
    orders: { buy: 'Buy', sell: 'Sell', empty: { title: 'None' } },
    source: { 'player-poco': 'Player', 'npc-poco': 'NPC' },
    reauthHint: 'Reconnect for market',
  },
  industry: { title: 'Industry', reauthHint: 'Reconnect for industry' },
};
const LAZY = ['market', 'industry'];
const LEAVES = leafPaths(EN, LAZY);
const refs = (code: string) => [...referencedLeaves(code, LEAVES, LAZY)].sort();

function merge(into: LocaleTree, from: LocaleTree): LocaleTree {
  for (const [key, value] of Object.entries(from)) {
    const current = into[key];
    if (typeof value === 'object' && typeof current === 'object') merge(current, value);
    else into[key] = typeof value === 'object' ? merge({}, value) : value;
  }
  return into;
}

describe('referencedLeaves', () => {
  it('finds a plain key literal, in any quote style or JSX attribute', () => {
    expect(refs(`t('market.title')`)).toEqual(['market.title']);
    expect(refs(`t("market.orders.buy")`)).toEqual(['market.orders.buy']);
    expect(refs('t(`market.orders.sell`)')).toEqual(['market.orders.sell']);
    expect(refs(`<Trans i18nKey="industry.title" />`)).toEqual(['industry.title']);
  });

  it('takes every leaf under a subtree key (returnObjects, or a prefix constant)', () => {
    expect(refs(`const BASE = 'market.orders';`)).toEqual([
      'market.orders.buy',
      'market.orders.empty.title',
      'market.orders.sell',
    ]);
  });

  it('takes the plural and context variants of a key', () => {
    expect(refs(`t('market.items', { count })`)).toEqual([
      'market.items_one',
      'market.items_other',
    ]);
  });

  it('keeps hyphens inside a key segment', () => {
    expect(refs(`t('market.source.player-poco')`)).toEqual(['market.source.player-poco']);
  });

  it('takes every leaf under a template prefix that ends at a dot', () => {
    expect(refs('t(`market.orders.${side}`)')).toEqual([
      'market.orders.buy',
      'market.orders.empty.title',
      'market.orders.sell',
    ]);
    expect(refs('t(`industry.${key}`)')).toEqual(['industry.reauthHint', 'industry.title']);
  });

  it('takes every sibling a template can complete mid-segment', () => {
    expect(refs('t(`market.sort${dir}`)')).toEqual(['market.sortAsc', 'market.sortDesc']);
  });

  it('takes the named leaf in every lazy section for a key composed from a variable section', () => {
    expect(refs('t(`${namespace}.reauthHint`)')).toEqual([
      'industry.reauthHint',
      'market.reauthHint',
    ]);
  });

  it('ignores a bare section name, a missing key, and non-lazy sections', () => {
    expect(refs(`const tab = 'market'; t('common.save'); t('market.nope')`)).toEqual([]);
    expect(refs(`const marketing = 'marketing.title';`)).toEqual([]);
  });

  it('tells apart sections where one name prefixes another, in either list order', () => {
    const tree: LocaleTree = { pi: { title: 'PI' }, piShared: { slots: 'Slots' } };
    for (const sections of [
      ['pi', 'piShared'],
      ['piShared', 'pi'],
    ]) {
      const leaves = leafPaths(tree, sections);
      expect(
        [...referencedLeaves(`t('piShared.slots'); t('pi.title')`, leaves, sections)].sort()
      ).toEqual(['pi.title', 'piShared.slots']);
    }
  });
});

describe('planLocaleSplit', () => {
  const sources = {
    '/src/Shell.tsx': `t('common.save'); t('market.title')`,
    '/src/Market.tsx': `t('market.title'); t('market.orders.buy'); t('market.items', { count })`,
    '/src/Industry.tsx': `t('industry.title')`,
    '/src/Gate.tsx': 't(`${ns}.reauthHint`)',
  };
  const plan = planLocaleSplit(EN, sources, LAZY, new Set(), '/src', 0);

  it('puts one key used by several files in one group they all import', () => {
    const shared = plan.importsByFile.get('/src/Shell.tsx')!;
    expect(shared).toHaveLength(1);
    expect(plan.groups.get(shared[0])).toEqual({ market: { title: 'Market' } });
    expect(plan.importsByFile.get('/src/Market.tsx')).toContain(shared[0]);
  });

  it('groups each key with the others used by exactly the same files', () => {
    const own = plan.importsByFile
      .get('/src/Market.tsx')!
      .filter((id) => !plan.importsByFile.get('/src/Shell.tsx')!.includes(id));
    expect(own.map((id) => plan.groups.get(id))).toEqual([
      {
        market: {
          orders: { buy: 'Buy' },
          items_one: '{{count}} item',
          items_other: '{{count}} items',
        },
      },
    ]);
  });

  it('keeps non-lazy sections and every unreferenced lazy key in the shell', () => {
    expect(plan.shell).toEqual({
      common: { save: 'Save' },
      market: {
        sortAsc: 'Ascending',
        sortDesc: 'Descending',
        orders: { sell: 'Sell', empty: { title: 'None' } },
        source: { 'player-poco': 'Player', 'npc-poco': 'NPC' },
      },
    });
  });

  it('gives files with no lazy keys nothing to import', () => {
    expect(plan.importsByFile.has('/src/Nothing.tsx')).toBe(false);
  });

  it('loses nothing: shell plus every group is the whole locale', () => {
    const union = merge(merge({}, plan.shell), {});
    for (const group of plan.groups.values()) merge(union, group);
    expect(union).toEqual(EN);
  });
});

describe('planLocaleSplit merging by chunk', () => {
  const sources = {
    '/src/app.ts': `import('./Page'); import('./Other');`,
    '/src/Page.ts': `import './a'; import './b'; t('market.title')`,
    '/src/a.ts': `t('market.orders.buy')`,
    '/src/b.ts': `t('market.orders.sell')`,
    '/src/Other.ts': `t('industry.title')`,
  };
  const plan = (fileCost?: number) =>
    planLocaleSplit(EN, sources, LAZY, new Set(), '/src', fileCost);
  const groupsOf = (p: ReturnType<typeof plan>, file: string) =>
    (p.importsByFile.get(file) ?? []).map((id) => p.groups.get(id)!);

  it('gives the keys of one dynamic chunk one group, whichever of its files name them', () => {
    const merged = plan();
    expect(merged.groups.size).toBe(2);
    expect(groupsOf(merged, '/src/a.ts')).toEqual(groupsOf(merged, '/src/Page.ts'));
    expect(groupsOf(merged, '/src/a.ts')).toEqual([
      { market: { title: 'Market', orders: { buy: 'Buy', sell: 'Sell' } } },
    ]);
  });

  it('ignores stories, which are never built', () => {
    const withStory = { ...sources, '/src/Other.stories.tsx': `t('market.sortAsc')` };
    const built = planLocaleSplit(EN, withStory, LAZY, new Set(), '/src');
    expect(built.importsByFile.has('/src/Other.stories.tsx')).toBe(false);
    expect((built.shell.market as LocaleTree).sortAsc).toBe('Ascending');
  });

  it('makes every file import the group of each key it names, after merging', () => {
    const merged = plan();
    for (const [file, code] of Object.entries(sources)) {
      const imported = groupsOf(merged, file).flatMap((tree) => leafPaths(tree, LAZY));
      for (const leaf of refs(code)) expect(imported, `${file}: ${leaf}`).toContain(leaf);
    }
  });

  it('never merges chunks that no screen loads together', () => {
    expect(groupsOf(plan(), '/src/Other.ts')).toEqual([{ industry: { title: 'Industry' } }]);
  });

  it('merges a shared key into a chunk only while the extra bytes cost less than a file', () => {
    const shared = { ...sources, '/src/Other.ts': `t('industry.title'); t('market.title')` };
    const size = (fileCost: number) =>
      planLocaleSplit(EN, shared, LAZY, new Set(), '/src', fileCost).groups.size;
    expect(size(0)).toBe(3);
    expect(size(4096)).toBe(1);
  });
});

describe('group ids', () => {
  it('do not shift when an unrelated key gains or loses a group', () => {
    const before = planLocaleSplit(EN, {
      '/src/A.tsx': `t('market.title')`,
      '/src/B.tsx': `t('market.orders.buy')`,
      '/src/C.tsx': `t('industry.title')`,
    });
    const after = planLocaleSplit(EN, {
      '/src/A.tsx': `t('market.title')`,
      '/src/AA.tsx': `t('market.orders.sell')`,
      '/src/B.tsx': `t('market.orders.buy')`,
      '/src/C.tsx': `t('industry.title')`,
    });
    for (const file of ['/src/A.tsx', '/src/B.tsx', '/src/C.tsx']) {
      expect(after.importsByFile.get(file)).toEqual(before.importsByFile.get(file));
    }
  });
});

describe('group ids across checkouts', () => {
  it('depend only on paths below the source root, wherever the checkout lives', () => {
    const at = (srcRoot: string) =>
      planLocaleSplit(
        EN,
        { [`${srcRoot}/A.tsx`]: `t('market.title')` },
        LAZY,
        new Set(),
        srcRoot
      ).groups.keys();
    expect([...at('/home/src/proj/src')]).toEqual([...at('/tmp/proj/src')]);
  });
});

describe('planLocaleSplit with startup files', () => {
  it('keeps every key a startup file names in the shell, so no group loads at boot', () => {
    const plan = planLocaleSplit(
      EN,
      {
        '/src/Shell.tsx': `t('market.title')`,
        '/src/Market.tsx': `t('market.title'); t('market.orders.buy')`,
      },
      LAZY,
      new Set(['/src/Shell.tsx'])
    );
    expect(plan.importsByFile.has('/src/Shell.tsx')).toBe(false);
    expect([...plan.groups.values()]).toEqual([{ market: { orders: { buy: 'Buy' } } }]);
    expect((plan.shell.market as LocaleTree).title).toBe('Market');
  });
});

describe('staticImportClosure', () => {
  const sources = {
    '/src/main.tsx': [
      "import './i18n';",
      "import { a } from '@/lib/a';",
      "import type { T } from './types';",
      "const lazy = () => import('./routes/Page');",
      "export { b } from './b';",
    ].join('\n'),
    '/src/i18n/index.ts': '',
    '/src/lib/a.ts': "import { c } from '../c';",
    '/src/c.tsx': '',
    '/src/b.ts': '',
    '/src/types.ts': '',
    '/src/routes/Page.tsx': "import { d } from './d';",
    '/src/routes/d.ts': '',
  };

  it('follows static value imports and re-exports, not type-only or dynamic ones', () => {
    expect([...staticImportClosure(sources, ['/src/main.tsx'], '/src')].sort()).toEqual([
      '/src/b.ts',
      '/src/c.tsx',
      '/src/i18n/index.ts',
      '/src/lib/a.ts',
      '/src/main.tsx',
    ]);
  });

  it('walks from every root it is given', () => {
    expect(
      staticImportClosure(sources, ['/src/main.tsx', '/src/routes/Page.tsx'], '/src')
    ).toContain('/src/routes/d.ts');
  });
});

describe('the real en.json against the real sources', () => {
  const all = import.meta.glob<string>(
    ['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}', '!/src/**/*.d.ts', '!/src/test/**'],
    { query: '?raw', import: 'default', eager: true }
  );
  const sources = Object.fromEntries(
    Object.entries(all).filter(([file]) => !file.startsWith('/src/i18n/'))
  );
  const roots = STARTUP_ROOTS.map((root) => `/src/${root}`);
  const startup = staticImportClosure(all, roots, '/src');
  const plan = planLocaleSplit(en as LocaleTree, sources, LAZY_SECTIONS, startup, '/src');

  it('walks the real startup graph from roots that all exist', () => {
    for (const root of roots) expect(Object.keys(all)).toContain(root);
    expect(startup).toContain('/src/i18n/index.ts');
    expect(startup).toContain('/src/app/App.tsx');
  });

  it('gives no startup file a group to import: its keys are all in the shell', () => {
    for (const file of startup) expect(plan.importsByFile.has(file)).toBe(false);
  });

  it('splits into a shell and groups that together are exactly en.json', () => {
    const union = merge({}, plan.shell);
    for (const group of plan.groups.values()) merge(union, group);
    expect(union).toEqual(en);
  });

  it('loads a handful of locale files on the Corp page, not hundreds', () => {
    const loaded = new Set(
      [...staticImportClosure(all, ['/src/routes/Corp.tsx'], '/src')].flatMap(
        (file) => plan.importsByFile.get(file) ?? []
      )
    );
    expect(loaded.size).toBeLessThan(60);
  });

  it('only ever splits a section on the lazy list', () => {
    for (const group of plan.groups.values()) {
      for (const section of Object.keys(group)) expect(LAZY_SECTIONS).toContain(section);
    }
  });

  it('moves most of the locale out of the shell', () => {
    const shellBytes = JSON.stringify(plan.shell).length;
    expect(shellBytes / JSON.stringify(en).length).toBeLessThan(0.211);
  });

  const chunk = staticImportClosure(
    all,
    ['/src/features/overview/widgets/data/overviewBuilders.ts'],
    '/src'
  );
  const corpChunk = staticImportClosure(all, ['/src/routes/Corp.tsx'], '/src');
  const translator = async (...chunks: ReadonlySet<string>[]): Promise<I18n> => {
    const i18n = createInstance();
    await i18n.init({
      lng: 'en',
      resources: { en: { translation: plan.shell } },
      interpolation: { escapeValue: false },
    });
    const files = chunks.flatMap((closure) => [...closure]);
    for (const id of new Set(files.flatMap((file) => plan.importsByFile.get(file) ?? []))) {
      i18n.addResourceBundle('en', 'translation', plan.groups.get(id)!, true, false);
    }
    return i18n;
  };

  it('ships the widget chart copy with the Overview builder chunk, so a chart never shows a raw key', async () => {
    const NOW = Date.UTC(2026, 10, 30, 8, 0);
    const draw = (i18n: I18n) => {
      const t: Translate = (key, opts) => i18n.t(key, opts);
      return JSON.stringify(
        jumpTimerCharts({
          t,
          now: NOW,
          zone: 'UTC',
          running: [{ key: 'clone', label: 'Clone jump', endsAt: NOW + 3_600_000 }],
          idle: [],
        })
      );
    };
    expect(draw(await translator())).toMatch(/widgetCharts\./);

    const i18n = await translator(chunk);
    expect(draw(i18n)).not.toMatch(/widgetCharts\./);
    const named = new Set(
      [...chunk].flatMap((file) => [
        ...referencedLeaves(all[file] ?? '', leafPaths(en, ['widgetCharts']), ['widgetCharts']),
      ])
    );
    expect(named.size).toBeGreaterThan(0);
    for (const leaf of named) expect(i18n.exists(leaf), leaf).toBe(true);
  });

  it('draws every Overview and Corp widget story from the copy its chunk loads, with no raw key', async () => {
    const stories = import.meta.glob<Record<string, unknown>>(
      '/src/features/overview/widgets/*.stories.tsx'
    );
    const i18n = await translator(chunk, corpChunk);
    await ensureBuilders(allKindIds());
    drawn.length = 0;
    for (const [file, load] of Object.entries(stories)) {
      const module = await load();
      const meta = module.default as { loaders?: (() => unknown)[] } | undefined;
      for (const loader of meta?.loaders ?? []) await loader();
      for (const [name, story] of Object.entries(module)) {
        const render = (story as { render?: (args: object, ctx: object) => ReactElement })?.render;
        if (name === 'default' || !render) continue;
        const from = drawn.length;
        renderToStaticMarkup(createElement(I18nextProvider, { i18n }, render({}, {})));
        for (const entry of drawn.slice(from)) entry.story = `${file.split('/').pop()} ${name}`;
      }
    }
    const raw = drawn.flatMap(({ story, kind, view }) =>
      [...JSON.stringify(view).matchAll(/\b(?:overview\.widgets|widgetCharts)\.[\w.-]+/g)].map(
        ([key]) => `${story} (${kind}): ${key}`
      )
    );
    expect(raw).toEqual([]);
    const kinds = new Set(drawn.map(({ kind }) => kind));
    expect(kinds).toContain('mercenaryDens');
    expect(kinds).toContain('corpDeadlines');
  });

  it('keeps the Corp Board widget builders, and so their copy, out of the startup graph', () => {
    const corpBuilders = [...startup].filter((file) =>
      /\/widgets\/data\/corp[A-Z]\w*Models\.ts$/.test(file)
    );
    expect(corpBuilders).toEqual([]);
  });

  it('keeps the Overview widget builders, and so their chart copy, out of the startup graph', () => {
    const builders = [...startup].filter((file) =>
      /\/widgets\/data\/(overviewBuilders|\w+Models|\w+Charts|chartBuilders)\.ts$/.test(file)
    );
    expect(builders).toEqual([]);
  });
});
