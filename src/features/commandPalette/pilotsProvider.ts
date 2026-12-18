import { isPilotName } from '@/engine/pilotList/parsePilotPaste';
import type { PilotSummary } from '@/features/travel/pilotLookup';
import { GROUP_LIMIT, type PaletteProvider } from './types';

const LOOKUP_PAUSE_MS = 350;
const MIN_LENGTH = 3;

export interface PilotsProviderOptions {
  readonly search: (query: string, signal: AbortSignal) => Promise<readonly PilotSummary[]>;
  readonly open: (characterId: number) => void;
  readonly hint: string;
  readonly debounceMs?: number;
}

function pause(ms: number, signal: AbortSignal): Promise<boolean> {
  return new Promise((done) => {
    if (signal.aborted) return done(false);
    const timer = setTimeout(() => done(true), ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        done(false);
      },
      { once: true }
    );
  });
}

export function createPilotsProvider({
  search,
  open,
  hint,
  debounceMs = LOOKUP_PAUSE_MS,
}: PilotsProviderOptions): PaletteProvider {
  return {
    id: 'pilots',
    labelKey: 'commandPalette.groups.pilots',
    order: 9,
    minQueryLength: MIN_LENGTH,
    search: async (query, signal) => {
      if (!isPilotName(query)) return [];
      if (!(await pause(debounceMs, signal))) return [];
      try {
        const pilots = await search(query, signal);
        if (signal.aborted) return [];
        return pilots.slice(0, GROUP_LIMIT).map((pilot) => ({
          id: String(pilot.characterId),
          label: pilot.name,
          hint,
          run: () => open(pilot.characterId),
        }));
      } catch {
        return [];
      }
    },
  };
}
