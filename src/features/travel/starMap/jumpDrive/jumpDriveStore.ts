import { create } from 'zustand';
import type { JumpDriveClassId } from '@/engine/route/jumpDriveReach';

interface JumpDriveRangeState {
  originId: number | null;
  shipClass: JumpDriveClassId;
  toggle: (systemId: number) => void;
  setShipClass: (shipClass: JumpDriveClassId) => void;
  clear: () => void;
}

export const useJumpDriveRange = create<JumpDriveRangeState>((set) => ({
  originId: null,
  shipClass: 'jumpFreighter',
  toggle: (systemId) => set((s) => ({ originId: s.originId === systemId ? null : systemId })),
  setShipClass: (shipClass) => set({ shipClass }),
  clear: () => set({ originId: null }),
}));
