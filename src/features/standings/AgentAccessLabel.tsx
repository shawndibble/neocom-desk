import { useTranslation } from 'react-i18next';
import { cx } from '@/lib/cx';
import { fixed1 } from '@/lib/fixedFormat';
import type { AgentAccessMark } from './agentStandings';

export function AgentAccessLabel({
  access,
  className,
}: {
  access: AgentAccessMark;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <span
      className={cx(
        'shrink-0 text-xs whitespace-nowrap',
        access.open ? 'text-text-dim' : 'text-warning',
        className
      )}
    >
      {access.open
        ? t('publicInfo.npc.known.accessOpen')
        : t('publicInfo.npc.known.accessNeeds', { needs: fixed1(access.needs ?? 0) })}
    </span>
  );
}
