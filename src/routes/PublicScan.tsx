import { useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { StatChip, StatChips } from '@/components/ui';
import { useMarkPublicRouteRendered } from '@/app/routeFocus';
import { classifyPilotPaste } from '@/engine/pilotList/parsePilotPaste';
import { ShareShell } from '@/features/share/ShareShell';
import { FleetBoard } from '@/features/travel/FleetBoard';
import { PilotListView } from '@/features/travel/PilotListView';
import { formatNumber } from '@/lib/numberLocale';
import type { PilotListState } from '@/lib/shortcuts';

export const PublicDscan = () => <PublicScan kind="dscan" />;
export const PublicLocal = () => <PublicScan kind="local" />;

function PublicScan({ kind }: { kind: 'dscan' | 'local' }) {
  useMarkPublicRouteRendered();
  const { t } = useTranslation();
  const given = (useLocation().state as Partial<PilotListState> | null)?.pilotListText;
  const [text] = useState(given);
  const paste = useMemo(() => (text ? classifyPilotPaste(text) : null), [text]);
  if (text === undefined || paste === null) return <Navigate to="/" replace />;
  if (paste.kind !== kind) return <Navigate to="/" replace />;
  return (
    <ShareShell
      title={t(`publicScan.${kind}Title`)}
      notice={t('publicScan.notSaved')}
      openInApp={{ path: '/travel/pilot', state: { pilotListText: text } satisfies PilotListState }}
      wide={kind === 'local'}
    >
      {paste.kind === 'dscan' ? (
        <>
          <StatChips className="border-b border-line px-1 py-2">
            <StatChip label={t('dscanShare.linesLabel')} value={formatNumber(paste.rows.length)} />
          </StatChips>
          <FleetBoard rows={paste.rows} />
        </>
      ) : (
        <PilotListView paste={paste} signedOut />
      )}
    </ShareShell>
  );
}
