import { lazy, Suspense, startTransition, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Spinner, Tabs, useTabsId } from '@/components/ui';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useDataDrivenDefaultTab, usePageTab } from '@/lib/usePageTab';
import { useRouteSnapshot } from '@/lib/useRouteSnapshot';
import { tabPath } from '@/lib/pageTabs';
import {
  isMiningTabShown,
  loadMiningTabPresence,
  miningLandingTab,
} from '@/features/miningTax/tabPresence';
import { MINING_TABS } from '@/app/pageTabs';
import { isVisitorPath } from '@/app/visitorMode';
import { named, preloadFrom } from '@/app/routeChunks';

const TAB_LOADERS = {
  tax: named(() => import('@/features/miningTax/TaxTab'), 'TaxTab'),
  logs: named(() => import('@/features/miningTax/LogsTab'), 'LogsTab'),
  survey: named(() => import('@/features/survey/SurveyTab'), 'SurveyTab'),
};
const TaxTab = lazy(TAB_LOADERS.tax);
const LogsTab = lazy(TAB_LOADERS.logs);
const SurveyTab = lazy(TAB_LOADERS.survey);
const preloadTab = preloadFrom(TAB_LOADERS);

export function MoonMiningTax() {
  const { t } = useTranslation();
  const activeCharacterId = useActiveCharacter((state) => state.activeCharacterId);
  const hydrated = useActiveCharacter((state) => state.hydrated);
  const [tab, setTab] = usePageTab(MINING_TABS);
  const tabsId = useTabsId();
  const { pathname, search, hash } = useLocation();
  const { data: presence, loading } = useRouteSnapshot(loadMiningTabPresence, undefined, {
    cacheKey: 'miningTabPresence',
  });
  const choosingDefaultTab = useDataDrivenDefaultTab(MINING_TABS, {
    ready: !loading,
    tab: presence ? miningLandingTab(presence) : MINING_TABS.defaultTab,
  });

  const [openedTax, setOpenedTax] = useState(false);
  if (tab === 'tax' && !openedTax && !choosingDefaultTab) setOpenedTax(true);
  const keepTax = openedTax || tab === 'tax';

  if (!hydrated && !isVisitorPath(pathname)) {
    return <Spinner block="page" label={t('common.loading')} />;
  }
  if (activeCharacterId === null && !isVisitorPath(pathname)) {
    return <Navigate to="/characters" replace />;
  }
  if (choosingDefaultTab) {
    return <Spinner block="page" label={t('common.loading')} />;
  }
  if (!loading && tab === 'logs' && presence && !presence.hasLogs) {
    const landing = tabPath(MINING_TABS, miningLandingTab(presence));
    return <Navigate to={{ pathname: landing, search, hash }} replace />;
  }

  const tabBar = (
    <Tabs
      tabsId={tabsId}
      label={t('miningTax.title')}
      value={tab}
      onChange={(id) => startTransition(() => setTab(id as typeof tab))}
      onPreload={preloadTab}
      tabs={MINING_TABS.tabs
        .filter((item) => isMiningTabShown(presence, item.id, keepTax))
        .map((item) => ({ id: item.id, label: t(item.labelKey) }))}
    />
  );

  return (
    <div className="mx-auto max-w-page space-y-4">
      <Suspense fallback={<Spinner block="page" label={t('common.loading')} />}>
        {tab === 'logs' && <LogsTab tabBar={tabBar} tabsId={tabsId} />}
        {tab === 'tax' && <TaxTab tabBar={tabBar} tabsId={tabsId} />}
        {tab === 'survey' && <SurveyTab tabBar={tabBar} tabsId={tabsId} />}
      </Suspense>
    </div>
  );
}
