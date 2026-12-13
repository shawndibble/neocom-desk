import { useTranslation } from 'react-i18next';
import { TypeIconLabel } from '@/components/TypeIconLabel';
import { Panel } from '@/components/ui';
import { ItemInfoLink } from '@/features/entities';
import { FITTING_SLOT_KINDS, type Fitting, type FittingModule } from '@/engine/fittings/types';

function countAlike(modules: readonly FittingModule[], stacked: boolean) {
  const counted = new Map<string, { module: FittingModule; count: number }>();
  modules.forEach((module, index) => {
    const key = stacked ? `${module.typeId}:${module.chargeTypeId}` : String(index);
    const seen = counted.get(key);
    if (seen) seen.count += 1;
    else counted.set(key, { module, count: 1 });
  });
  return [...counted.values()];
}

interface FittingModuleListProps {
  fitting: Fitting;
  typeName: (typeId: number) => string;
  title?: string;
  linkNames?: boolean;
  stacked?: boolean;
}

export function FittingModuleList({
  fitting,
  typeName,
  title,
  linkNames = false,
  stacked = false,
}: FittingModuleListProps) {
  const { t } = useTranslation();
  const name = (typeId: number) => (
    <TypeIconLabel typeId={typeId}>
      {linkNames ? (
        <ItemInfoLink typeId={typeId}>{typeName(typeId)}</ItemInfoLink>
      ) : (
        typeName(typeId)
      )}
    </TypeIconLabel>
  );

  const groups = FITTING_SLOT_KINDS.map((rack) => ({
    rack,
    modules: countAlike(
      fitting.modules.filter((module) => module.slot === rack),
      stacked
    ),
  })).filter((group) => group.modules.length > 0);

  if (groups.length === 0 && fitting.drones.length === 0 && fitting.cargo.length === 0) {
    return null;
  }

  const list = (
    <div className="space-y-3 text-xs">
      {groups.map(({ rack, modules }) => (
        <div key={rack}>
          <p className="font-semibold tracking-widest text-text-dim uppercase">
            {t(`fittings.list.rack.${rack}`)}
          </p>
          <ul>
            {modules.map(({ module, count }, index) => (
              <li key={index}>
                {name(module.typeId)}
                {module.chargeTypeId !== undefined && <> — {name(module.chargeTypeId)}</>}
                {count > 1 && <> x{count}</>}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {fitting.drones.length > 0 && (
        <div>
          <p className="font-semibold tracking-widest text-text-dim uppercase">
            {t('fittings.list.drones')}
          </p>
          <ul>
            {fitting.drones.map((drone, index) => (
              <li key={index}>
                {name(drone.typeId)} x{drone.quantity}
              </li>
            ))}
          </ul>
        </div>
      )}
      {fitting.cargo.length > 0 && (
        <div>
          <p className="font-semibold tracking-widest text-text-dim uppercase">
            {t('fittings.list.cargo')}
          </p>
          <ul>
            {fitting.cargo.map((item, index) => (
              <li key={index}>
                {name(item.typeId)} x{item.quantity}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );

  return title === undefined ? list : <Panel title={title}>{list}</Panel>;
}
