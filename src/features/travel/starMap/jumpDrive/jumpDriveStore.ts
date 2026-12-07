import { create } from 'zustand';
import type { JumpDriveClassId } from '@/engine/route/jumpDriveReach';
import { MAX_STOPS } from '@/engine/route/tripPlan';

interface JumpDriveRangeState {
  startId: number | null;
  originId: number | null;
  hops: number[];
  shipClass: JumpDriveClassId | null;
  lit: ReadonlySet<number>;
  setLit: (lit: ReadonlySet<number>) => void;
  toggle: (systemId: number) => void;
  jumpTo: (systemId: number) => void;
  undoHop: () => void;
  setShipClass: (shipClass: JumpDriveClassId | null) => void;
  clear: () => void;
}

const NONE: ReadonlySet<number> = new Set();
const OFF = { startId: null, originId: null, hops: [], lit: NONE };

export const useJumpDriveRange = create<JumpDriveRangeState>((set) => ({
  ...OFF,
  shipClass: null,
  setLit: (lit) => set({ lit }),
  toggle: (systemId) =>
    set((s) =>
      s.originId === systemId ? OFF : { startId: systemId, originId: systemId, hops: [], lit: NONE }
    ),
  jumpTo: (systemId) =>
    set((s) =>
      s.originId === null || s.originId === systemId || s.hops.length >= MAX_STOPS
        ? s
        : { hops: [...s.hops, systemId], originId: systemId, lit: NONE }
    ),
  undoHop: () =>
    set((s) => {
      const hops = s.hops.slice(0, -1);
      return { hops, originId: hops.at(-1) ?? s.startId, lit: NONE };
    }),
  setShipClass: (shipClass) => set({ shipClass }),
  clear: () => set(OFF),
}));
