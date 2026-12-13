import { PILOTS } from './fleetOpsFixtures';

export interface InfoSubject {
  readonly name: string;
  readonly characterId?: number;
  readonly corporationId?: number;
  readonly allianceId?: number;
  readonly line: string;
  readonly tabs: readonly (
    'character' | 'corporation' | 'alliance' | 'employment' | 'interactions'
  )[];
}

export const CHARACTER_SUBJECT: InfoSubject = {
  name: 'Mira Teskanen',
  characterId: PILOTS.find((pilot) => pilot.name === 'Mira Teskanen')!.id,
  line: 'Signal Cartel · No alliance',
  tabs: ['character', 'corporation', 'employment', 'interactions'],
};
