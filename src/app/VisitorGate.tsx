import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { PageHeader, Spinner, Tabs, useTabsId } from '@/components/ui';
import { useCharacterCountOrLoading } from '@/features/character/useCharacters';
import { usePageTab } from '@/lib/usePageTab';
import type { PageTabs } from '@/lib/pageTabs';
import { pageTitleFor } from './documentTitle';
import { PAGE_TABS } from './pageTabs';
import type { AppRoutePath } from './routeScopes';
import { VisitorSignInCard } from './VisitorSignInCard';
import { isVisitorPath } from './visitorMode';

export function VisitorGate({ path, children }: { path: AppRoutePath; children: ReactNode }) {
  const { t } = useTranslation();
  const characterCount = useCharacterCountOrLoading();
  const { pathname } = useLocation();
  if (characterCount === undefined) return <Spinner block="page" label={t('common.loading')} />;
  if (characterCount > 0 || isVisitorPath(pathname)) return <>{children}</>;
  return <VisitorBlankPage path={path} />;
}

function VisitorBlankPage({ path }: { path: AppRoutePath }) {
  const { t } = useTranslation();
  const tabs = PAGE_TABS[path];
  const title = pageTitleFor(path, t);
  return (
    <div className="mx-auto max-w-page space-y-4">
      <PageHeader title={title} />
      {tabs && <BlankTabs page={tabs} label={title} />}
      <VisitorSignInCard>{t('visitor.pageNeedsLogin')}</VisitorSignInCard>
    </div>
  );
}

function BlankTabs({ page, label }: { page: PageTabs; label: string }) {
  const { t } = useTranslation();
  const [tab, setTab] = usePageTab(page);
  const tabsId = useTabsId();
  return (
    <Tabs
      tabsId={tabsId}
      label={label}
      value={tab}
      onChange={setTab}
      tabs={page.tabs.map((item) => ({ id: item.id, label: t(item.labelKey) }))}
    />
  );
}
