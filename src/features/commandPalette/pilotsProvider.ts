import { isPilotName } from '@/engine/pilotList/parsePilotPaste';
import { MIN_RECIPIENT_SEARCH_LENGTH } from '@/features/character/mailRecipientSearch';
import type { PilotSummary } from '@/features/travel/pilotLookup';
import { abortableSleep } from '@/lib/abortableSleep';
import { LOOKUP_DEBOUNCE_MS } from '@/lib/useDebouncedValue';
import { GROUP_LIMIT, type PaletteProvider } from './types';

export interface PilotsProviderOptions {
  readonly search: (query: string, signal: AbortSignal) => Promise<readonly PilotSummary[]>;
  readonly open: (characterId: number) => void;
  readonly hint: string;
  readonly debounceMs?: number;
}

export function createPilotsProvider({
  search,
  open,
  hint,
  debounceMs = LOOKUP_DEBOUNCE_MS,
}: PilotsProviderOptions): PaletteProvider {
  const lookup = async (query: string, signal: AbortSignal) => {
    if (!(await abortableSleep(debounceMs, signal))) return [];
    const pilots = await search(query, signal);
    return pilots.slice(0, GROUP_LIMIT).map((pilot) => ({
      id: String(pilot.characterId),
      label: pilot.name,
      hint,
      run: () => open(pilot.characterId),
    }));
  };
  return {
    id: 'pilots',
    labelKey: 'commandPalette.groups.pilots',
    order: 9,
    minQueryLength: MIN_RECIPIENT_SEARCH_LENGTH,
    search: (query, signal) => (isPilotName(query) ? lookup(query, signal) : []),
  };
}
