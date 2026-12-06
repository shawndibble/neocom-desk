import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Spinner } from '@/components/ui';
import type { AsyncLoad } from '@/lib/useAsyncLoad';
import type { ZkillFailureReason } from '@/lib/zkillboard';
import { zkillFailureKey } from '@/lib/zkillFailureKey';

export type ZkillRead<T> = { ok: true; value: T } | { ok: false; reason: ZkillFailureReason };

export function ZkillGate<T>({
  load,
  children,
}: {
  load: AsyncLoad<ZkillRead<T>>;
  children: (value: T) => ReactNode;
}) {
  const { t } = useTranslation();
  const read = load.data;
  if (read === undefined) return <Spinner size="sm" label={t('placeInfo.system.loadingKills')} />;
  if (read.ok) return <>{children(read.value)}</>;
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm text-text-dim">
      {t(zkillFailureKey(read.reason, 'travel.kills.unavailable'))}
      <Button size="sm" onClick={load.retry}>
        {t('common.retry')}
      </Button>
    </p>
  );
}
