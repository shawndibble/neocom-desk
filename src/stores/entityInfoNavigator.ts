import type { EntityInfoTarget } from '@/lib/entityInfo';
import type { KillmailDetail } from '@/lib/zkillboard';

export interface EntityInfoNavigator {
  open: (target: EntityInfoTarget) => void;
  close: () => void;
  back: () => void;
  setTab: (tab: string | null) => void;
}

let current: EntityInfoNavigator | null = null;

export function registerEntityInfoNavigator(navigator: EntityInfoNavigator): () => void {
  current = navigator;
  return () => {
    if (current === navigator) current = null;
  };
}

export function getEntityInfoNavigator(): EntityInfoNavigator | null {
  return current;
}

export interface KnownKillmail {
  hash?: string;
  value?: number | null;
  detail?: KillmailDetail | null;
}

const knownKillmails = new Map<number, KnownKillmail>();

export function knownKillmail(killmailId: number): KnownKillmail | undefined {
  return knownKillmails.get(killmailId);
}

export function openKillmail(killmailId: number, known: KnownKillmail = {}): void {
  knownKillmails.set(killmailId, { ...knownKillmails.get(killmailId), ...known });
  current?.open({ kind: 'killmail', id: killmailId, hash: known.hash });
}
