import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Spinner } from '@/components/ui';
import type { SystemKillsSummary } from '@/engine/route/systemKills';
import { zkillFailureKey } from '@/lib/zkillFailureKey';
import type { SystemKillsLoad } from './useSystemKills';

export function KillsGate({
  load,
  children,
}: {
  load: SystemKillsLoad;
  children: (summary: SystemKillsSummary) => ReactNode;
}) {
  const { t } = useTranslation();
  const read = load.data;
  if (read === undefined) return <Spinner size="sm" label={t('placeInfo.system.loadingKills')} />;
  if (read.ok) return <>{children(read.summary)}</>;
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm text-text-dim">
      {t(zkillFailureKey(read.reason, 'travel.kills.unavailable'))}
      <Button size="sm" onClick={load.retry}>
        {t('common.retry')}
      </Button>
    </p>
  );
}
