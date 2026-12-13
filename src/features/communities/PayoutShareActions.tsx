import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { useCopiedField } from '@/features/miningTax/settleUpFields';
import { OpenInEveButton } from '@/features/openInEve/OpenInEveButton';
import { useOpenInEve } from '@/features/openInEve/useOpenInEve';

export function PayoutOpenInEvePrompt() {
  const { blockedReason, missingGroups } = useOpenInEve({ kind: 'information', id: 0 });
  return missingGroups.length > 0 ? <p className="text-xs text-text-dim">{blockedReason}</p> : null;
}

function OpenPilotButton({ characterId, name }: { characterId: number; name: string }) {
  const { missingGroups } = useOpenInEve({ kind: 'information', id: characterId });
  return missingGroups.length > 0 ? null : (
    <OpenInEveButton kind="information" id={characterId} name={name} />
  );
}

export function PayoutShareActions({
  characterId,
  pilotName,
  isk,
}: {
  characterId: number | null;
  pilotName: string;
  isk: number;
}) {
  const { t } = useTranslation();
  const { copied, copy } = useCopiedField();
  const copyButton = (kind: 'name' | 'amount', label: string, text: string) => (
    <Button size="sm" aria-label={`${label}: ${pilotName}`} onClick={() => void copy(kind, text)}>
      {copied === kind ? (
        <Icon.Done size={Icon.ICON_SIZE.sm} />
      ) : (
        <Icon.CopyToClipboard size={Icon.ICON_SIZE.sm} />
      )}
      {label}
    </Button>
  );
  return (
    <span className="flex flex-wrap items-center justify-end gap-1">
      {copyButton('name', t('communities.payouts.detail.copyName'), pilotName)}
      {copyButton('amount', t('communities.payouts.detail.copyAmount'), String(isk))}
      {characterId !== null && <OpenPilotButton characterId={characterId} name={pilotName} />}
    </span>
  );
}
