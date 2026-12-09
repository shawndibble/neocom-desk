import { createLocalSetting } from '@/lib/useLocalSetting';
import { createSyncedSetting } from '@/lib/useSyncedSetting';
import type { Swatch } from '@/components/ui/swatches';
import {
  parseHiddenNav,
  parseNavColors,
  parseRecentNav,
  pushRecentNav,
  type NavColors,
} from './navRail';

export const useHiddenNav = createSyncedSetting<readonly string[]>({
  key: 'sync.navHidden',
  defaultValue: [],
  parse: parseHiddenNav,
});

export const useNavColors = createSyncedSetting<NavColors>({
  key: 'sync.navColors',
  defaultValue: {},
  parse: parseNavColors,
});

export const useRecentNav = createLocalSetting<readonly string[]>({
  key: 'navRecent',
  defaultValue: [],
  parse: parseRecentNav,
});

export function toggleHiddenNav(path: string): void {
  const { value, setValue } = useHiddenNav.getState();
  const next = value.includes(path) ? value.filter((entry) => entry !== path) : [...value, path];
  void setValue(parseHiddenNav(next) ?? []);
}

export function setNavColor(path: string, swatch: Swatch | null): void {
  const { value, setValue } = useNavColors.getState();
  const next = { ...value };
  if (swatch === null) delete next[path];
  else next[path] = swatch;
  void setValue(next);
}

export async function recordRecentNav(viewPath: string): Promise<void> {
  if (!useRecentNav.getState().hydrated) await useRecentNav.getState().hydrate();
  const { value, setValue } = useRecentNav.getState();
  if (value[0] === viewPath) return;
  await setValue(pushRecentNav(value, viewPath));
}
