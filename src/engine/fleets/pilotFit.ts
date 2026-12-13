import type { FleetOp, FleetPilotShip } from './types';

export function pilotEft(
  op: Pick<FleetOp, 'fits'>,
  pilot: Pick<FleetPilotShip, 'fitId' | 'eft'>
): string | null {
  return pilot.eft ?? op.fits.find((fit) => fit.id === pilot.fitId)?.eft ?? null;
}

export function attendanceEft(
  op: Pick<FleetOp, 'fits' | 'signUps' | 'waiting'>,
  characterId: number,
  shipTypeId: number
): string | null {
  const entry = [...op.waiting, ...op.signUps].find(
    (pilot) => pilot.characterId === characterId && pilot.shipTypeId === shipTypeId
  );
  return entry ? pilotEft(op, entry) : null;
}
