import { useTranslation } from 'react-i18next';
import { MenuItem } from '@/components/ui';
import { useFleetCommand } from './fleetCommandStore';

export function FleetPilotMenuItems({
  characterId,
  name,
}: {
  characterId: number;
  name: string | null;
}) {
  const { t } = useTranslation();
  const run = useFleetCommand((state) => state.run);
  return (
    <MenuItem onSelect={() => run({ kind: 'note', characterId, name: name ?? `#${characterId}` })}>
      {t('fleets.signups.menu.standingNote')}
    </MenuItem>
  );
}
