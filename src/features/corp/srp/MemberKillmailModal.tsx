import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Spinner } from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { repaymentHidden, shipFitValue } from '@/engine/srpAppraisal';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { formatIsk } from '@/lib/isk';
import type { DoctrineCheckRecord, DoctrinePreview } from '../srpTypes';
import { basisText } from './srpClaimText';
import { esiKillmailLink, isUsablePreview, type MemberClaim } from './srpMemberModel';
import { ClaimStatePill } from './MemberClaimsList';
import { SrpKillmailDialog } from './SrpKillmailDialog';
import { HullFitRows, Row, type Read } from './srpKillmailParts';
import { DoctrineCheckView } from './DoctrineCheckView';

export interface KillmailSubject {
  killmailId: number;
  killmailHash: string;
  hullName: string;
}

interface Props {
  subject: KillmailSubject;
  canFile: boolean;
  busy: boolean;
  previewDoctrine: (killmail: string) => Promise<DoctrinePreview>;
  onFile: (check?: DoctrineCheckRecord) => void;
  onClose: () => void;
}

function usePreview(
  subject: KillmailSubject,
  previewDoctrine: Props['previewDoctrine']
): Read<DoctrinePreview> {
  const { killmailId, killmailHash } = subject;
  const load = useCallback(
    () => previewDoctrine(esiKillmailLink(killmailId, killmailHash)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [killmailId, killmailHash]
  );
  const read = useKeyedLoad(String(killmailId), load);
  if (read.status === 'failed') return 'failed';
  if (read.status !== 'ready') return 'loading';
  return isUsablePreview(read.data) ? read.data : 'failed';
}

function LossValueRows({ preview }: { preview: Read<DoctrinePreview> }) {
  const { t } = useTranslation();
  if (typeof preview !== 'object') return null;
  const { killmailValue, hullValue, fitValue } = preview.values;
  return (
    <dl className="mt-2 max-w-sm space-y-1">
      {killmailValue !== null && (
        <Row label={t('srpKillmail.killmailValue')}>{formatIsk(killmailValue)}</Row>
      )}
      <HullFitRows hullValue={hullValue} fitValue={fitValue} />
    </dl>
  );
}

function Payout({ preview }: { preview: Read<DoctrinePreview> }) {
  const { t } = useTranslation();
  if (preview === 'loading') return <Spinner size="sm" delayMs={200} />;
  if (preview === 'failed') {
    return <p className="text-sm text-text-dim">{t('srpKillmail.previewFailed')}</p>;
  }
  const { quote, values } = preview;
  if (quote.kind === 'not-covered') {
    return <Pill tone="danger">{t('srpMember.lost.notCovered')}</Pill>;
  }
  const hidden =
    quote.kind === 'amount' &&
    repaymentHidden(quote.isk, shipFitValue(values.hullValue, values.fitValue));
  if (quote.kind !== 'amount' || hidden) {
    return <p className="text-sm font-medium">{t('srpKillmail.officerWillReview')}</p>;
  }
  return (
    <>
      <p className={eyebrowClassName}>{t('srpKillmail.pays')}</p>
      <div className="flex items-baseline gap-2">
        <span className="text-3xl font-semibold tabular-nums">
          {t('srp.officer.iskAmount', { isk: formatIsk(quote.isk) })}
        </span>
        <Pill tone="success">{t('srpKillmail.covered')}</Pill>
      </div>
      <p className="mt-1 text-xs text-text-dim">{basisText(t, quote.basis)}</p>
    </>
  );
}

export function MemberKillmailModal({
  subject,
  canFile,
  busy,
  previewDoctrine,
  onFile,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const preview = usePreview(subject, previewDoctrine);
  const ready = typeof preview === 'object' ? preview : null;
  const fileable = canFile && ready?.quote.kind !== 'not-covered';
  return (
    <SrpKillmailDialog
      killmailId={subject.killmailId}
      killmailHash={subject.killmailHash}
      hullName={subject.hullName}
      check={ready?.check}
      onClose={onClose}
      actions={
        fileable && (
          <Button variant="primary" loading={busy} onClick={() => onFile(ready?.check)}>
            {t('srpKillmail.file')}
          </Button>
        )
      }
      summary={
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <Payout preview={preview} />
            <LossValueRows preview={preview} />
          </div>
          <DoctrineCheckView check={ready?.check} audience="pilot" />
        </div>
      }
    />
  );
}

export function ClaimKillmailModal({
  claim,
  hullName,
  onClose,
}: {
  claim: MemberClaim;
  hullName: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <SrpKillmailDialog
      killmailId={claim.killmailId}
      killmailHash={claim.killmailHash}
      hullName={hullName}
      check={claim.doctrineCheck}
      onClose={onClose}
      summary={
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <ClaimStatePill state={claim.state} />
          <span className="tabular-nums">
            {claim.amount === null
              ? t('srpMember.claims.officerWillSet')
              : `${formatIsk(claim.amount)} ISK`}
          </span>
        </p>
      }
    />
  );
}
