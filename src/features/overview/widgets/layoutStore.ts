import { db } from '@/db';
import { isSyncConfigured } from '@/app/syncStatus';
import { subscribeSyncStatus } from '@/sync/status';
import { createSettingStore } from '@/lib/settingStore';
import { settingCoercer } from '@/lib/useLocalSetting';
import { PHONE_QUERY } from '@/lib/useIsPhone';
import { createSyncedSetting } from '@/lib/useSyncedSetting';
import { LEGACY_SYNCED_OVERVIEW_LAYOUT_KEY, OVERVIEW_LAYOUT_KEY } from './layoutKeys';
import { getKind, storedShow } from './kinds';
import {
  cleanTrendHubs,
  cleanColumns,
  cleanTrendItems,
  DEFAULT_RAIDS_RADIUS,
  isPlexPlan,
  isWidgetScope,
  isCampaignFaction,
  isRaidsRadius,
  rangesOf,
  type OverviewLayout,
  type Widget,
  type WidgetRange,
  cleanHiddenKinds,
  cleanHiddenLayers,
} from './layout';
import { migrateRetiredKind } from './migrate';
import { SIZES } from './sizes';
import { isRowsPerPage } from './tableSortPage';
import { isPlainRecord } from '@/engine/guards';

export { OVERVIEW_LAYOUT_KEY };

function parseWidget(stored: unknown): Widget | null {
  const raw = isPlainRecord(stored) ? migrateRetiredKind(stored) : stored;
  if (!isPlainRecord(raw) || typeof raw.id !== 'string' || typeof raw.kind !== 'string')
    return null;
  const def = getKind(raw.kind);
  if (!def) return raw as unknown as Widget;

  const out: Record<string, unknown> = { ...raw };
  if (!SIZES.includes(raw.size as never)) out.size = def.defaultSize;
  if (raw.view === 'list') out.view = 'table';
  if (!def.views.includes(out.view as never)) out.view = def.defaultView;
  if (!isWidgetScope(raw.scope)) out.scope = 'header';
  delete out.showOnPhone;
  if (typeof raw.title !== 'string') delete out.title;
  if (!rangesOf(def.id).includes(raw.range as WidgetRange)) {
    if (def.hasRange) out.range = def.defaultRange;
    else delete out.range;
  }
  if (!isRowsPerPage(raw.rowsPerPage)) delete out.rowsPerPage;
  if (!def.hasCalendarEvents || raw.calendarEvents !== 'all') delete out.calendarEvents;
  const hiddenKinds = cleanHiddenKinds(raw.hiddenKinds);
  if (!def.hasCalendarEvents || hiddenKinds.length === 0) delete out.hiddenKinds;
  else out.hiddenKinds = hiddenKinds;
  if (!def.hasRaidsWhere || raw.raidsWhere !== 'near') delete out.raidsWhere;
  if (
    !def.hasRaidsWhere ||
    !isRaidsRadius(raw.raidsRadius) ||
    raw.raidsRadius === DEFAULT_RAIDS_RADIUS
  ) {
    delete out.raidsRadius;
  }
  if (!def.hasPlexPlan || !isPlexPlan(raw.plexPer30Days)) delete out.plexPer30Days;
  if (!def.hasProfitSource) delete out.profitSource;
  if (
    !def.hasCampaignFaction ||
    !isCampaignFaction(raw.campaignFaction) ||
    raw.campaignFaction === 'all'
  ) {
    delete out.campaignFaction;
  }
  const hiddenLayers = cleanHiddenLayers(raw.hiddenLayers);
  if (!def.hasLayerPicker || hiddenLayers.length === 0) delete out.hiddenLayers;
  else out.hiddenLayers = hiddenLayers;
  const show = storedShow(def, raw.show);
  if (show) out.show = show;
  else delete out.show;
  const items = cleanTrendItems(raw.trendItems);
  if (!def.hasTrendSources || items.length === 0) delete out.trendItems;
  else out.trendItems = items;
  const columns = cleanColumns(raw.columns);
  if (columns.length === 0) delete out.columns;
  else out.columns = columns;
  const hubs = cleanTrendHubs(raw.trendHubs);
  if (!def.hasTrendSources || hubs.length === 0) delete out.trendHubs;
  else out.trendHubs = hubs;
  return out as unknown as Widget;
}

export function parseLayout(raw: unknown): OverviewLayout | null {
  if (!isPlainRecord(raw) || !Array.isArray(raw.widgets)) return null;
  const seen = new Set<string>();
  const widgets: Widget[] = [];
  for (const entry of raw.widgets) {
    const widget = parseWidget(entry);
    if (!widget || seen.has(widget.id)) continue;
    seen.add(widget.id);
    widgets.push(widget);
  }
  return {
    ...raw,
    version: typeof raw.version === 'number' ? raw.version : 1,
    widgets,
  } as OverviewLayout;
}

export function seedLayout(legacy: unknown, isPhone: boolean): OverviewLayout | null {
  if (!isPlainRecord(legacy) || !Array.isArray(legacy.widgets)) return null;
  const kept = isPhone
    ? legacy.widgets.filter((entry) => !(isPlainRecord(entry) && entry.showOnPhone === false))
    : legacy.widgets;
  return parseLayout({ ...legacy, widgets: kept });
}

function onPhoneNow(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.(PHONE_QUERY).matches;
}

export const useOverviewLayout = createSettingStore<OverviewLayout | null>({
  defaultValue: null,
  coerce: settingCoercer<OverviewLayout | null>(null, parseLayout),
  read: async () => {
    const own = await db.settings.get(OVERVIEW_LAYOUT_KEY);
    if (own !== undefined) return own;
    const legacy = await db.settings.get(LEGACY_SYNCED_OVERVIEW_LAYOUT_KEY);
    const seeded = legacy === undefined ? null : seedLayout(legacy.value, onPhoneNow());
    if (seeded === null) return undefined;
    try {
      await db.settings.add({ key: OVERVIEW_LAYOUT_KEY, value: seeded });
    } catch {
      const raced = await db.settings.get(OVERVIEW_LAYOUT_KEY);
      if (raced !== undefined) return raced;
    }
    return { value: seeded };
  },
  write: async (value) => {
    await db.settings.put({ key: OVERVIEW_LAYOUT_KEY, value });
  },
  subscribeExternal: (reread) => {
    if (!isSyncConfigured()) return;
    let seenAt: number | null = null;
    subscribeSyncStatus((status) => {
      if (status.state !== 'idle' || status.lastSyncedAt === null) return;
      if (status.lastSyncedAt === seenAt) return;
      seenAt = status.lastSyncedAt;
      reread();
    });
  },
});

export const CORP_OVERVIEW_LAYOUT_KEY = 'sync.corpOverviewLayout';

export const useCorpOverviewLayout = createSyncedSetting<OverviewLayout | null>({
  key: CORP_OVERVIEW_LAYOUT_KEY,
  defaultValue: null,
  parse: parseLayout,
});
