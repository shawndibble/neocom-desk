import {
  blank,
  failedBuilders,
  statusOf,
  type Builder,
  type KindDef,
  type KindShape,
} from './builderKit';
import { KIND_SHAPES } from './kindShapes';
import type { BuildContext, FeedId, Feeds, KindView } from './types';
import { settingsContext, type ViewSettings } from './viewSettings';
import type { EsiEndpointId } from '@/esi/registry';
import { getKind, type WidgetSize, type WidgetView } from '../kinds';
import type { WidgetScope } from '../layout';

const loadOverviewBuilders = () => import('./overviewBuilders').then((m) => m.OVERVIEW_BUILDERS);

const awaitingBuilder: Builder = () => blank(null, statusOf(undefined, { loading: true }));

function withBuilder(kind: string, shape: KindShape | KindDef): KindDef {
  if ('build' in shape) return shape;
  return {
    ...shape,
    build: awaitingBuilder,
    loadBuild: () =>
      loadOverviewBuilders().then((builders) => {
        const build = builders[kind];
        if (!build) throw new Error(`No Overview builder for ${kind}`);
        return build;
      }),
  };
}

const KINDS: Record<string, KindDef> = Object.fromEntries(
  Object.entries(KIND_SHAPES).map(([kind, shape]) => [kind, withBuilder(kind, shape)])
);

export function registerKindDefs(defs: Readonly<Record<string, KindDef>>): void {
  Object.assign(KINDS, defs);
}

export const kindDef = (kind: string): KindDef | undefined => KINDS[kind];

export const allKindIds = (): string[] => Object.keys(KINDS);

function resolved(kind: string, settings?: ViewSettings) {
  const def = KINDS[kind];
  if (!def) return undefined;
  return def.bySettings && settings ? def.bySettings(settingsContext(kind, settings)) : def;
}

export function feedsOf(
  kind: string,
  settings?: ViewSettings,
  scopeAll = false
): readonly FeedId[] | undefined {
  const reads = resolved(kind, settings);
  if (scopeAll && reads?.scope === 'account') {
    const all = reads.allFeeds ?? KINDS[kind]?.allFeeds;
    if (all) return all;
  }
  return reads?.feeds;
}

export const kindHasAllFeeds = (kind: string): boolean => KINDS[kind]?.allFeeds !== undefined;

function chartFeedsOf(kind: string, scopeAll: boolean): readonly FeedId[] {
  const chart = KINDS[kind]?.chartFeeds;
  if (!chart) return [];
  return scopeAll && chart.allFeeds ? chart.allFeeds : chart.feeds;
}

export function viewFeedsOf(
  kind: string,
  settings?: ViewSettings,
  scopeAll = false
): readonly FeedId[] | undefined {
  const feeds = feedsOf(kind, settings, scopeAll);
  const chart = chartFeedsOf(kind, scopeAll);
  return feeds && chart.length > 0 ? [...feeds, ...chart] : feeds;
}

export type FeedReader =
  | string
  | ({ kind: string; scope?: WidgetScope; view?: WidgetView; size?: WidgetSize } & ViewSettings);

const drawsChartFeeds = (reader: Exclude<FeedReader, string>): boolean => {
  const sizes = KINDS[reader.kind]?.chartFeeds?.sizes;
  return (
    sizes !== undefined &&
    reader.view === 'chart' &&
    (reader.size === undefined || sizes.includes(reader.size))
  );
};

export function feedsFor(readers: readonly FeedReader[]): FeedId[] {
  const out = new Set<FeedId>();
  for (const reader of readers) {
    if (typeof reader === 'string') {
      for (const feed of feedsOf(reader) ?? []) out.add(feed);
      continue;
    }
    const scopeAll = reader.scope !== undefined && reader.scope !== 'header';
    const feeds = drawsChartFeeds(reader)
      ? viewFeedsOf(reader.kind, reader, scopeAll)
      : feedsOf(reader.kind, reader, scopeAll);
    for (const feed of feeds ?? []) out.add(feed);
  }
  return [...out];
}

export function endpointsOf(kind: string, settings?: ViewSettings): readonly EsiEndpointId[] {
  const reads = resolved(kind, settings);
  return reads && 'endpoints' in reads ? reads.endpoints : (getKind(kind)?.endpoints ?? []);
}

export function kindSumsAcrossCharacters(kind: string, settings?: ViewSettings): boolean {
  return resolved(kind, settings)?.scope === 'account';
}

const lazyBuilders = new Map<string, Builder>();
const lazyLoads = new Map<string, Promise<void>>();
const lazyListeners = new Set<() => void>();
let lazyEpoch = 0;

export const builderEpoch = (): number => lazyEpoch;

export function subscribeBuilders(listener: () => void): () => void {
  lazyListeners.add(listener);
  return () => {
    lazyListeners.delete(listener);
  };
}

export function ensureBuilders(kinds: readonly string[]): Promise<void> {
  const loads = kinds.flatMap((kind) => {
    const def = KINDS[kind];
    if (!def?.loadBuild || lazyBuilders.has(kind)) return [];
    let load = lazyLoads.get(kind);
    if (!load) {
      load = def.loadBuild().then(
        (build) => {
          lazyBuilders.set(kind, build);
          failedBuilders.delete(kind);
          lazyLoads.delete(kind);
          lazyEpoch += 1;
          for (const listener of lazyListeners) listener();
        },
        (error: unknown) => {
          lazyLoads.delete(kind);
          failedBuilders.add(kind);
          lazyEpoch += 1;
          for (const listener of lazyListeners) listener();
          throw error;
        }
      );
      lazyLoads.set(kind, load);
    }
    return [load];
  });
  return Promise.all(loads).then(() => undefined);
}

function placeholder(kind: string): KindView {
  return {
    ...blank(null, {
      loading: false,
      needsPermission: false,
      error: false,
      hasData: true,
      isEmpty: true,
    }),
    summary: kind,
  };
}

export function buildView(kind: string, feeds: Feeds, ctx: BuildContext): KindView {
  const def = KINDS[kind];
  if (!def) return placeholder(kind);
  const lazy = lazyBuilders.get(kind);
  if (lazy) return zeroIsClear(lazy(feeds, ctx));
  const standIn = def.build(feeds, ctx);
  if (failedBuilders.has(kind)) {
    return zeroIsClear({ ...standIn, status: { ...standIn.status, loading: false, error: true } });
  }
  return zeroIsClear(standIn);
}

function zeroIsClear(view: KindView): KindView {
  const { number } = view;
  if (number.value !== '0' || number.tone === 'clear') return view;
  return { ...view, number: { ...number, tone: 'clear' } };
}
