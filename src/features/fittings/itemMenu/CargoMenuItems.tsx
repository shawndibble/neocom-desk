import { useTranslation } from 'react-i18next';
import { MenuItem, MenuSeparator, MenuSub, MenuSubContent, MenuSubTrigger } from '@/components/ui';
import { OpenInEveItemMenuItems, ShowInfoMenuItem } from '@/features/market/ItemContextMenu';
import { ViewInMarketMenuItem } from '@/features/market/ViewInMarketMenuItem';
import { useFittingItemActions } from '../fittingItemActions';
import { slotName } from './menuContext';
import { ChargeLoadItems, GuardedMenuItem } from './shared';

export function CargoMenuItems({ typeId }: { typeId: number }) {
  const { t } = useTranslation();
  const actions = useFittingItemActions();
  if (actions === null) return null;
  const name = actions.typeName(typeId);
  const rack = actions.rackOf(typeId);
  const moduleRack = rack === null || rack === 'drone' ? null : rack;
  const count = moduleRack === null ? null : actions.slotCount(moduleRack);
  return (
    <>
      {moduleRack === null ? (
        <ChargeLoadItems actions={actions} typeId={typeId} fromCargo />
      ) : (
        <>
          <GuardedMenuItem
            reason={
              actions.canFitFirstFree(typeId, moduleRack) ? null : t('fittings.item.noFreeSlot')
            }
            onSelect={() => actions.fitFromCargo(typeId, moduleRack, 'firstFree')}
          >
            {t('fittings.item.fitFirstFree')}
          </GuardedMenuItem>
          <MenuSub>
            <MenuSubTrigger disabled={!count}>{t('fittings.item.fitInto')}</MenuSubTrigger>
            <MenuSubContent>
              {Array.from({ length: count ?? 0 }, (_, to) => (
                <MenuItem key={to} onSelect={() => actions.fitFromCargo(typeId, moduleRack, to)}>
                  {slotName(t, moduleRack, to)}
                </MenuItem>
              ))}
            </MenuSubContent>
          </MenuSub>
        </>
      )}
      <MenuItem onSelect={() => actions.changeCargoQuantity(typeId)}>
        {t('fittings.item.changeQuantity')}
      </MenuItem>
      <MenuSeparator />
      <ShowInfoMenuItem typeId={typeId} itemName={name} />
      <OpenInEveItemMenuItems typeId={typeId} />
      <ViewInMarketMenuItem typeId={typeId} />
      <MenuSeparator />
      <MenuItem className="text-danger" onSelect={() => actions.removeCargo(typeId)}>
        {t('fittings.ring.menu.remove', { name })}
      </MenuItem>
    </>
  );
}
