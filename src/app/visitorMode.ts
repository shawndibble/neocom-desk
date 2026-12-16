import { useCharacterCountOrLoading } from '@/features/character/useCharacters';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { pagePathFor } from './pagePathFor';
import { tabbedPageFor } from './pageTabs';
import { ROUTE_REQUIREMENTS, VISITOR, type RouteRequirement } from './routeScopes';

export function isVisitorPath(
  pathname: string,
  table: Readonly<Record<string, RouteRequirement>> = ROUTE_REQUIREMENTS
): boolean {
  return table[tabbedPageFor(pathname)?.base ?? pagePathFor(pathname)] === VISITOR;
}

export function useVisitorMode(): boolean {
  const activeId = useActiveCharacter((state) => state.activeCharacterId);
  return useCharacterCountOrLoading() === 0 && activeId === null;
}

export function useHasCharacter(): boolean {
  const activeId = useActiveCharacter((state) => state.activeCharacterId);
  return (useCharacterCountOrLoading() ?? 0) > 0 || activeId !== null;
}

export function visitorLocked(visitor: boolean, path: string, scopeLocked: boolean): boolean {
  return visitor ? !isVisitorPath(path) : scopeLocked;
}

export function lockedTipKey(visitor: boolean): string {
  return visitor ? 'nav.visitorLocked' : 'reauth.navLocked';
}
