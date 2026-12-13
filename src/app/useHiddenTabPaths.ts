import { useMemo } from 'react';
import { tabPath } from '@/lib/pageTabs';
import { INDUSTRY_TABS } from '@/features/industry/industryTabs';
import { useHasProductionLogs } from '@/features/industry/useHasProductionLogs';
import { MOONS_TAB_PATHS, useMoonsTabsHidden } from '@/features/corp/moons/moonsTabsHidden';
import { useEmptyFleetPaths } from '@/features/fleets/useEmptyFleetPaths';

const NO_LOGS: readonly string[] = [tabPath(INDUSTRY_TABS, 'logs')];

export function useHiddenTabPaths(): ReadonlySet<string> {
  const hasLogs = useHasProductionLogs();
  const moonsUnchosen = useMoonsTabsHidden();
  const emptyFleetPaths = useEmptyFleetPaths();
  const key = [
    ...(hasLogs ? [] : NO_LOGS),
    ...(moonsUnchosen ? MOONS_TAB_PATHS : []),
    ...emptyFleetPaths,
  ].join('|');
  return useMemo(() => new Set(key === '' ? [] : key.split('|')), [key]);
}
