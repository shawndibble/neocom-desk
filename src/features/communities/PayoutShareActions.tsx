import { useTranslation } from 'react-i18next';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconButton,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { useCopiedField } from '@/features/miningTax/settleUpFields';
import { OpenInEveButton } from '@/features/openInEve/OpenInEveButton';
import { OpenInEveMenuItem } from '@/features/openInEve/OpenInEveMenuItem';
import { useOpenInEve } from '@/features/openInEve/useOpenInEve';
import { useIsPhone } from '@/lib/useIsPhone';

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
  collapse = 'open',
}: {
  characterId: number | null;
  pilotName: string;
  isk: number;
  collapse?: 'open' | 'all';
}) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const { copied, copy } = useCopiedField();
  const fields = [
    { kind: 'name', label: t('communities.payouts.detail.copyName'), text: pilotName },
    { kind: 'amount', label: t('communities.payouts.detail.copyAmount'), text: String(isk) },
  ] as const;
  const inMenu = phone && collapse === 'all';
  return (
    <span className="flex flex-wrap items-center justify-end gap-1">
      {!inMenu &&
        fields.map(({ kind, label, text }) => (
          <Button
            key={kind}
            size="sm"
            aria-label={`${label}: ${pilotName}`}
            onClick={() => void copy(kind, text)}
          >
            {copied === kind ? (
              <Icon.Done size={Icon.ICON_SIZE.sm} />
            ) : (
              <Icon.CopyToClipboard size={Icon.ICON_SIZE.sm} className="max-sm:hidden" />
            )}
            {label}
          </Button>
        ))}
      {!phone && characterId !== null && (
        <OpenPilotButton characterId={characterId} name={pilotName} />
      )}
      {phone && (inMenu || characterId !== null) && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton
              size="sm"
              icon={<Icon.More />}
              label={t('fleets.payouts.actionsFor', { name: pilotName })}
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {inMenu &&
              fields.map(({ kind, label, text }) => (
                <DropdownMenuItem key={kind} onSelect={() => void copy(kind, text)}>
                  {label}
                </DropdownMenuItem>
              ))}
            {characterId !== null && <OpenInEveMenuItem kind="information" id={characterId} />}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {inMenu && copied !== null && (
        <span role="status" className="text-xs text-success">
          {t('fleets.payouts.copied')}
        </span>
      )}
    </span>
  );
}
