import { useMemo } from 'react';
import { tabPath } from '@/lib/pageTabs';
import { INDUSTRY_TABS } from '@/features/industry/industryTabs';
import { useHasProductionLogs } from '@/features/industry/useHasProductionLogs';
import { MOONS_TAB_PATHS, useMoonsTabsHidden } from '@/features/corp/moons/moonsTabsHidden';
import { useVettingHasDecided } from '@/features/corp/vetting/vettingDecidedStore';
import { VETTING_TABS } from '@/features/corp/vetting/vettingTabs';
import { useHasNoColonies } from '@/features/pi/useHasNoColonies';
import { PI_TABS } from './pageTabs';

export function useHiddenTabPaths(): ReadonlySet<string> {
  const hasLogs = useHasProductionLogs();
  const moonsUnchosen = useMoonsTabsHidden();
  const noColonies = useHasNoColonies();
  const hasDecided = useVettingHasDecided();
  return useMemo(
    () =>
      new Set([
        ...(hasLogs ? [] : [tabPath(INDUSTRY_TABS, 'logs')]),
        ...(moonsUnchosen ? MOONS_TAB_PATHS : []),
        ...(noColonies ? [tabPath(PI_TABS, 'colonies')] : []),
        ...(hasDecided ? [] : [tabPath(VETTING_TABS, 'decided')]),
      ]),
    [hasLogs, moonsUnchosen, noColonies, hasDecided]
  );
}
