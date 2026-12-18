import { useEndpointsGranted } from '@/app/useGrantedScopes';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { PILOT_SEARCH_ENDPOINTS } from './pilotLookup';

export function usePilotSuggestCharacterId(): number | null {
  const activeCharacterId = useActiveCharacter((state) => state.activeCharacterId);
  const granted = useEndpointsGranted(PILOT_SEARCH_ENDPOINTS) === true;
  return granted ? activeCharacterId : null;
}
