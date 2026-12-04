import { describe, expect, it } from 'vitest';
import { SETTINGS_TABS } from '@/app/pageTabs';
import { tabPath } from '@/lib/pageTabs';
import { listNavDestinations } from '@/app/navDestinations';
import { SETTINGS_SEARCH_KEYS } from '@/app/settingsSearchKeys';
import { createPagesProvider } from '@/features/commandPalette/providers';
import en from '@/i18n/locales/en.json';

const NOT_A_SETTINGS_FIELD = new Set([
  'settings.navLabel',
  'settings.sharedPopTimeLabel',
  'settings.notifications.channelInfoLabel',
  'settings.notifications.applyToAllLabel',
  'settings.notifications.toggleLabel',
  'settings.notifications.toggleAllCharactersLabel',
  'settings.notifications.sharedMoonPopMuteLabel',
  'settings.doctrines.deleteLabel',
  'settings.doctrines.tableLabel',
  'settings.doctrines.dialog.eftLabel',
  'settings.doctrines.dialog.fittingLabel',
  'settings.doctrines.dialog.nameLabel',
  'settings.fleetLabel',
  'settings.hullRules.resultsLabel',
  'settings.hullRules.searchLabel',
  'settings.hullRules.tableLabel',
  'settings.linkLabel',
  'settings.onLabel',
  'settings.reclaimLabel',
  'settings.sectionsLabel',
  'settings.watchlist.addLabel',
  'settings.windowLabel',
]);

function labelKeys(node: unknown, prefix: string, out: string[] = []): string[] {
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    const path = `${prefix}.${key}`;
    if (typeof value === 'object' && value) labelKeys(value, path, out);
    else if (/label$/i.test(key)) out.push(path);
  }
  return out;
}

function lookup(key: string): unknown {
  return key.split('.').reduce<unknown>((node, part) => (node as never)?.[part], en);
}

const t = (key: string) => String(lookup(key) ?? key);

describe('settings search keys', () => {
  it('names a real en.json string for every key', () => {
    for (const keys of Object.values(SETTINGS_SEARCH_KEYS))
      for (const key of keys) expect(typeof lookup(key), key).toBe('string');
  });

  it('covers every tab and only real tabs', () => {
    expect(Object.keys(SETTINGS_SEARCH_KEYS).sort()).toEqual(
      SETTINGS_TABS.tabs.map((tab) => tab.id).sort()
    );
  });

  it('gives every Settings field label a keyword on its tab', () => {
    const covered = new Set(Object.values(SETTINGS_SEARCH_KEYS).flat());
    const missing = labelKeys(en.settings, 'settings').filter(
      (key) => !covered.has(key) && !NOT_A_SETTINGS_FIELD.has(key)
    );
    expect(missing).toEqual([]);
  });

  it.each([
    ['trade hub', 'market'],
    ['font', 'display'],
    ['week start', 'display'],
    ['LP value', 'market'],
  ])('finds the Settings tab for "%s"', (query, tab) => {
    const destinations = listNavDestinations({
      locked: new Set(),
      corpVisible: true,
      corpCapabilities: {} as never,
      t,
      settingsSearchKeys: SETTINGS_SEARCH_KEYS,
    });
    const answer = createPagesProvider({ destinations, navigate: () => {} }).search(
      query,
      new AbortController().signal
    ) as readonly { id: string }[];
    expect(answer.map((result) => result.id)).toContain(tabPath(SETTINGS_TABS, tab));
  });
});
