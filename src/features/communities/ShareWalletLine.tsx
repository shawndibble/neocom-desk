import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import type { ShareLink, ShareWalletEntry } from '@/engine/communities/fleetShareWallet';
import { highlightHref } from '@/lib/highlightParam';
import { useTimeZone } from '@/lib/timeFormat';
import { formatTimestamp } from '@/lib/timestamp';

export function WalletEntryLink({
  entry,
  labelKey,
}: {
  entry: ShareWalletEntry;
  labelKey: 'communities.payouts.detail.sentInGame' | 'communities.payouts.detail.received';
}) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  return (
    <Link
      to={highlightHref('/wallet/journal', entry.journalEntryId)}
      className={inlineLinkClassName}
    >
      {t(labelKey, { when: formatTimestamp(new Date(entry.date), timeZone) })}
    </Link>
  );
}

export function ShareLinkLine({ link }: { link: ShareLink | undefined }) {
  const { t } = useTranslation();
  if (!link) return null;
  if (link.kind === 'kept') return <span>{t('communities.payouts.detail.kept')}</span>;
  return <WalletEntryLink entry={link} labelKey="communities.payouts.detail.sentInGame" />;
}
