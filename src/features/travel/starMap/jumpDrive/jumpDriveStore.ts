import { create } from 'zustand';
import type { JumpDriveClassId } from '@/engine/route/jumpDriveReach';

export type JumpDriveChoice = JumpDriveClassId | 'hull';

interface JumpDriveRangeState {
  originId: number | null;
  shipClass: JumpDriveChoice | null;
  toggle: (systemId: number) => void;
  setShipClass: (shipClass: JumpDriveChoice) => void;
  clear: () => void;
}

export const useJumpDriveRange = create<JumpDriveRangeState>((set) => ({
  originId: null,
  shipClass: null,
  toggle: (systemId) => set((s) => ({ originId: s.originId === systemId ? null : systemId })),
  setShipClass: (shipClass) => set({ shipClass }),
  clear: () => set({ originId: null }),
}));
