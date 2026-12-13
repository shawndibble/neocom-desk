import { EMPTY_ATTENDANCE } from './attendance';
import { FLEET_CAP, type FleetOp, type FleetSignUp } from './types';

export function opFixture(patch: Partial<FleetOp> = {}): FleetOp {
  return {
    id: 'op-1',
    characterId: 1,
    creatorName: 'Creator',
    bossId: 1,
    bossName: 'Creator',
    name: 'Op',
    type: 'combat',
    audience: { kind: 'private', id: null, name: '' },
    startsAt: 0,
    formUp: '',
    briefing: '',
    calendarEventId: null,
    fits: [],
    takesSignUps: true,
    hasWaitlist: true,
    pilotLimit: FLEET_CAP,
    fleetId: null,
    startedAt: null,
    endedAt: null,
    cancelledAt: null,
    trackStatus: 'off',
    attendance: EMPTY_ATTENDANCE,
    signUps: [],
    waiting: [],
    ...patch,
  };
}

export function signUpFixture(characterId: number, patch: Partial<FleetSignUp> = {}): FleetSignUp {
  return {
    characterId,
    name: `Pilot ${characterId}`,
    role: 'dps',
    shipTypeId: 16227,
    fitId: null,
    eft: null,
    skills: null,
    at: characterId,
    answer: 'coming',
    ...patch,
  };
}
