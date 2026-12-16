import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { DataAgeBadge, IconButton, PageHeader, Spinner } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { useCharacterCountOrLoading } from '@/features/character/useCharacters';
import { useVisitorMode } from '@/app/visitorMode';
import { industryTabHref } from '@/features/industry/industryTabs';
import {
  BpcSourcingPanel,
  type BpcSourcingHeaderState,
} from '@/features/bpcContracts/BpcSourcingPanel';

export function BpcContracts() {
  const { t } = useTranslation();
  const visitor = useVisitorMode();
  const characterCount = useCharacterCountOrLoading();
  const [header, setHeader] = useState<BpcSourcingHeaderState | null>(null);
  if (characterCount === undefined) return <Spinner block="page" label={t('common.loading')} />;
  if (!visitor) return <Navigate to={industryTabHref('sourcing')} replace />;
  return (
    <div className="mx-auto max-w-page space-y-4">
      <PageHeader
        title={t('industry.bpcSearchTab')}
        meta={header?.dataAge ? <DataAgeBadge date={header.dataAge} /> : undefined}
        actions={
          header ? (
            <IconButton
              icon={<Icon.Refresh />}
              label={t('bpcContracts.refresh')}
              onClick={header.refresh}
              busy={header.busy}
            />
          ) : undefined
        }
      />
      <BpcSourcingPanel onHeaderChange={setHeader} />
    </div>
  );
}
