import { useTranslation } from 'react-i18next';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconButton,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { MenuKindContext } from '@/components/ui/rowActionsContext';
import { useCopiedField } from '@/features/miningTax/settleUpFields';
import { OpenInEveMenuItem } from '@/features/openInEve/OpenInEveMenuItem';
import { useOpenInEve } from '@/features/openInEve/useOpenInEve';

export function PayoutOpenInEvePrompt() {
  const { blockedReason, missingGroups } = useOpenInEve({ kind: 'information', id: 0 });
  return missingGroups.length > 0 ? <p className="text-xs text-text-dim">{blockedReason}</p> : null;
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
  const fields = [
    { kind: 'name', label: t('communities.payouts.detail.copyName'), text: pilotName },
    { kind: 'amount', label: t('communities.payouts.detail.copyAmount'), text: String(isk) },
  ] as const;
  return (
    <span className="flex flex-wrap items-center justify-end gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconButton
            size="sm"
            icon={copied === null ? <Icon.CopyToClipboard /> : <Icon.Done />}
            label={t('fleets.payouts.actionsFor', { name: pilotName })}
            tooltip={t('fleets.payouts.copyOrOpen')}
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {fields.map(({ kind, label, text }) => (
            <DropdownMenuItem key={kind} onSelect={() => void copy(kind, text)}>
              {label}
            </DropdownMenuItem>
          ))}
          {characterId !== null && (
            <MenuKindContext.Provider value="dropdown">
              <OpenInEveMenuItem kind="information" id={characterId} />
            </MenuKindContext.Provider>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {copied !== null && (
        <span role="status" className="text-xs text-success">
          {t('fleets.payouts.copied')}
        </span>
      )}
    </span>
  );
}
