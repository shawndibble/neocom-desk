import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import { Tooltip } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import type { KillItemGroup, KillItemLine } from '@/engine/losses/killItems';
import { KillmailDialog } from '@/features/travel/KillmailDialog';
import { useOpenKillFit } from '@/features/travel/useOpenKillFit';
import type { DoctrineCheckRecord } from '../srpTypes';
import { doctrineMarks } from './killmailFit';

function DoctrineMark({ off, quantity }: { off: number; quantity: number }) {
  const { t } = useTranslation();
  if (off > 0) {
    return (
      <span className="ml-auto flex shrink-0 items-center gap-1 text-warning">
        <Icon.Warn size={Icon.ICON_SIZE.sm} aria-hidden="true" />
        {off < quantity
          ? t('srpKillmail.mark.offSome', { off, quantity })
          : t('srpKillmail.mark.off')}
      </span>
    );
  }
  const label = t('srpKillmail.mark.doctrine');
  return (
    <Tooltip content={label} openOnTap>
      <span role="img" aria-label={label} tabIndex={0} className="ml-auto shrink-0 text-success">
        <Icon.Done size={Icon.ICON_SIZE.sm} aria-hidden="true" />
      </span>
    </Tooltip>
  );
}

function doctrineItemMarks(check: DoctrineCheckRecord | undefined) {
  return (groups: readonly KillItemGroup[]) => {
    const marks = doctrineMarks(groups, check);
    return (line: KillItemLine) => {
      const off = marks.get(line);
      return off === undefined ? null : <DoctrineMark off={off} quantity={line.quantity} />;
    };
  };
}

export function SrpKillmailDialog({
  killmailId,
  killmailHash,
  hullName,
  check,
  summary,
  actions,
  onClose,
}: {
  killmailId: number;
  killmailHash: string;
  hullName: string;
  check: DoctrineCheckRecord | undefined;
  summary: ReactNode;
  actions?: ReactNode;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const fit = useOpenKillFit();
  return (
    <KillmailDialog
      request={{ killmailId, hash: killmailHash }}
      title={t('srpKillmail.title', { hull: hullName })}
      onClose={onClose}
      onOpenFit={(fitting) => void fit.open(fitting)}
      openFailed={fit.failed}
      itemMarks={doctrineItemMarks(check)}
      actions={actions}
      summary={
        <div className="rounded-xs border border-line p-3">
          <ErrorBoundary
            fallback={<p className="text-sm text-text-dim">{t('srpKillmail.openFailed')}</p>}
          >
            {summary}
          </ErrorBoundary>
        </div>
      }
    />
  );
}
