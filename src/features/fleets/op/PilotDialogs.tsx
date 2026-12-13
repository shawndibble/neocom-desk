import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  MenuItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  Modal,
} from '@/components/ui';
import { useOpenInFittings } from '@/features/fittings/useOpenInFittings';
import { OpenInEveMenuItem } from '@/features/openInEve/OpenInEveMenuItem';
import { pilotEft } from '@/engine/fleets/pilotFit';
import { useFleetCatalog } from '../fleetFits';
import { fitLocationFor } from '../useFitLocation';
import { writeToClipboard } from '@/lib/clipboard';
import { FLEET_ROLES, type FleetOp, type FleetRole } from '@/engine/fleets/types';
import { changeOp } from '../fleetStore';
import { PublicCheckCard } from './PublicCheckCard';
import { StandingNote } from './StandingNote';

export interface PilotTarget {
  characterId: number;
  name: string;
  eft: string | null;
  fitId?: string | null;
}

type Open = { kind: 'checks' | 'note'; pilot: PilotTarget };

const setRole = (opId: string, characterId: number, role: FleetRole) =>
  changeOp(opId, (op) => ({
    signUps: op.signUps.map((s) => (s.characterId === characterId ? { ...s, role } : s)),
    waiting: op.waiting.map((w) => (w.characterId === characterId ? { ...w, role } : w)),
  }));

export function usePilotDialogs(op: FleetOp) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);

  const catalog = useFleetCatalog();
  const fittings = useOpenInFittings();
  const viewFit = (pilot: PilotTarget) => {
    const eft = pilotEft(op, { eft: pilot.eft, fitId: pilot.fitId ?? null });
    if (!eft || !catalog?.fromEft(eft)) return null;
    return (
      <MenuItem onSelect={() => fittings.open(() => fitLocationFor(catalog, eft))}>
        {t('fleets.signups.menu.viewFit')}
      </MenuItem>
    );
  };

  const menuItems = (
    pilot: PilotTarget,
    { checks, role, extra }: { checks: boolean; role?: FleetRole | null; extra?: ReactNode } = {
      checks: false,
    }
  ) => (
    <>
      {viewFit(pilot)}
      {checks && (
        <MenuItem onSelect={() => setOpen({ kind: 'checks', pilot })}>
          {t('fleets.signups.menu.publicChecks')}
        </MenuItem>
      )}
      <MenuItem onSelect={() => setOpen({ kind: 'note', pilot })}>
        {t('fleets.signups.menu.standingNote')}
      </MenuItem>
      {role && (
        <MenuSub>
          <MenuSubTrigger>{t('fleets.signups.menu.changeRole')}</MenuSubTrigger>
          <MenuSubContent>
            {FLEET_ROLES[op.type].map((next) => (
              <MenuItem key={next} onSelect={() => void setRole(op.id, pilot.characterId, next)}>
                {t(`fleets.op.role.${next}`)}
              </MenuItem>
            ))}
          </MenuSubContent>
        </MenuSub>
      )}
      <MenuItem onSelect={() => void writeToClipboard(pilot.name).catch(() => undefined)}>
        {t('fleets.signups.menu.copyName')}
      </MenuItem>
      <OpenInEveMenuItem kind="information" id={pilot.characterId} />
      {extra && (
        <>
          <MenuSeparator />
          {extra}
        </>
      )}
    </>
  );

  const title =
    open &&
    t(`fleets.signups.dialog.${open.kind}`, {
      name: open.pilot.name,
    });
  const dialogs = (
    <Modal open={open !== null} onClose={close} title={title ?? ''}>
      {open?.kind === 'checks' && (
        <PublicCheckCard pilotId={open.pilot.characterId} name={open.pilot.name} />
      )}
      {open?.kind === 'note' && <StandingNote pilot={open.pilot} onClose={close} />}
    </Modal>
  );

  return { menuItems, dialogs };
}
