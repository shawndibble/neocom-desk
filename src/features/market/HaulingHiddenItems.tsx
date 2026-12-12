import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, MenuGroup, MenuItem, Modal } from '@/components/ui';
import { restoreHaulingItem, hideHaulingItem, useHaulingHidden } from './haulingHidden';
import { ItemMoreActions } from './ItemContextMenu';

export function HaulingItemActions({ row }: { row: { typeId: number; name: string } }) {
  const { t } = useTranslation();
  return (
    <ItemMoreActions
      typeId={row.typeId}
      itemName={row.name}
      variant="ghost"
      size="sm"
      extraItems={
        <MenuGroup id="other">
          <MenuItem onSelect={() => void hideHaulingItem({ typeId: row.typeId, name: row.name })}>
            {t('market.hauling.hidden.menu')}
          </MenuItem>
        </MenuGroup>
      }
    />
  );
}

export function HaulingHiddenNote({ onShow }: { onShow: () => void }) {
  const { t } = useTranslation();
  const count = useHaulingHidden((s) => s.value.length);
  if (count === 0) return null;
  return (
    <span className="inline-flex items-center gap-2 text-[0.6875rem] text-text-dim">
      {t('market.hauling.hidden.note', { count })}
      <Button size="sm" variant="ghost" aria-haspopup="dialog" onClick={onShow}>
        {t('market.hauling.hidden.show')}
      </Button>
    </span>
  );
}

export function HaulingHiddenModal({
  open,
  onClose,
  onRestored,
}: {
  open: boolean;
  onClose: () => void;
  onRestored: () => void;
}) {
  const { t } = useTranslation();
  const items = useHaulingHidden((s) => s.value);
  const restored = useRef(false);
  const close = () => {
    onClose();
    if (restored.current) onRestored();
    restored.current = false;
  };
  return (
    <Modal open={open} onClose={close} title={t('market.hauling.hidden.title')}>
      <div className="flex flex-col gap-3">
        <p className="text-xs text-text-dim">{t('market.hauling.hidden.hint')}</p>
        {items.length === 0 ? (
          <p className="text-sm text-text-dim">{t('market.hauling.hidden.none')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {[...items]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((item) => (
                <li key={item.typeId} className="flex items-center justify-between gap-3 py-1.5">
                  <span className="min-w-0 text-sm break-words">{item.name}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={t('market.hauling.hidden.restoreItem', { item: item.name })}
                    onClick={() => {
                      restored.current = true;
                      void restoreHaulingItem(item.typeId);
                    }}
                  >
                    {t('market.hauling.hidden.restore')}
                  </Button>
                </li>
              ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
