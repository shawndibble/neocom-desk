import { create } from 'zustand';
import type { KillmailRequest } from '@/features/travel/pilotKillmailFit';

interface KillmailInfoModalState {
  request: Pick<KillmailRequest, 'killmailId' | 'hash'> | null;
  show: (request: Pick<KillmailRequest, 'killmailId' | 'hash'>) => void;
  clear: () => void;
}

export const useKillmailInfoModalStore = create<KillmailInfoModalState>((set) => ({
  request: null,
  show: (request) => set({ request }),
  clear: () => set({ request: null }),
}));
