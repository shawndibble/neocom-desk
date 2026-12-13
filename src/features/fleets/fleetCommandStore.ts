import { create } from 'zustand';
import type { FleetOpDraft } from './fleetStore';

export type FleetCommand =
  | { kind: 'new'; initial?: Partial<FleetOpDraft> }
  | { kind: 'track' }
  | { kind: 'note'; characterId: number; name: string };

interface FleetCommandState {
  command: FleetCommand | null;
  run: (command: FleetCommand) => void;
  clear: () => void;
}

export const useFleetCommand = create<FleetCommandState>((set) => ({
  command: null,
  run: (command) => set({ command }),
  clear: () => set({ command: null }),
}));
