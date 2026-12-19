import { useTranslation } from 'react-i18next';
import { Panel } from '@/components/ui';
import { SwapButton } from './SwapButton';
import { nameForType, type BlueprintCatalog } from './blueprintCatalog';

interface GroupCraftedPanelProps {
  craftedTypeIds: readonly number[];
  catalog: BlueprintCatalog;
  onBuyInstead: (typeID: number) => void;
}

export function GroupCraftedPanel({
  craftedTypeIds,
  catalog,
  onBuyInstead,
}: GroupCraftedPanelProps) {
  const { t } = useTranslation();
  return (
    <Panel title={t('industry.groupCraftedTitle', { count: craftedTypeIds.length })} padded={false}>
      <ul className="divide-y divide-line text-xs">
        {craftedTypeIds.map((typeID) => (
          <li key={typeID} className="flex items-center justify-between gap-2 px-2.5 py-1.5">
            <span className="truncate">{nameForType(catalog, typeID)}</span>
            <span className="flex shrink-0 items-center gap-2">
              <span className="shrink-0 text-[0.6875rem] font-semibold tracking-widest text-success uppercase">
                {t('industry.groupCraftedTag')}
              </span>
              <SwapButton
                material={{ typeID, remainingQuantity: 0 }}
                name={nameForType(catalog, typeID)}
                kind="buy"
                advice={undefined}
                onClick={() => onBuyInstead(typeID)}
              />
            </span>
          </li>
        ))}
      </ul>
      <p className="p-2.5 text-[0.6875rem] text-text-dim">{t('industry.groupCraftedHint')}</p>
    </Panel>
  );
}
