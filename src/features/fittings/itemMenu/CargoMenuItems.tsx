import { useTranslation } from 'react-i18next';
import { MenuItem, MenuSeparator, MenuSub, MenuSubContent, MenuSubTrigger } from '@/components/ui';
import { OpenInEveItemMenuItems, ShowInfoMenuItem } from '@/features/market/ItemContextMenu';
import { ViewInMarketMenuItem } from '@/features/market/ViewInMarketMenuItem';
import { useFittingItemActions } from '../fittingItemActions';
import { ChargeLoadItems, GuardedMenuItem } from './shared';

export function CargoMenuItems({ typeId }: { typeId: number }) {
  const { t } = useTranslation();
  const actions = useFittingItemActions();
  if (actions === null) return null;
  const name = actions.typeName(typeId);
  const rack = actions.rackOf(typeId);
  const moduleRack = rack === null || rack === 'drone' ? null : rack;
  const fitted = moduleRack === null ? [] : actions.fittedIn(moduleRack);
  return (
    <>
      {moduleRack === null ? (
        <ChargeLoadItems actions={actions} typeId={typeId} fromCargo />
      ) : (
        <>
          <GuardedMenuItem
            reason={actions.canFitFromCargo(moduleRack) ? null : t('fittings.item.noFreeSlot')}
            onSelect={() => actions.fitFromCargo(typeId, moduleRack, 'firstFree')}
          >
            {t('fittings.item.fitFirstFree')}
          </GuardedMenuItem>
          <MenuSub>
            <MenuSubTrigger disabled={fitted.length === 0}>
              {t('fittings.item.replaceModule')}
            </MenuSubTrigger>
            <MenuSubContent>
              {fitted.map((module) => (
                <MenuItem
                  key={module.typeId}
                  onSelect={() => actions.fitFromCargo(typeId, moduleRack, module.index)}
                >
                  {actions.typeName(module.typeId)}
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
