import { useCharacterCountOrLoading } from '@/features/character/useCharacters';
import { pagePathFor } from './pagePathFor';
import { tabbedPageFor } from './pageTabs';
import {
  ROUTE_REQUIREMENTS,
  VISITOR,
  VISITOR_OPEN_PATHS,
  type RouteRequirement,
} from './routeScopes';

export function isVisitorPath(
  pathname: string,
  table: Readonly<Record<string, RouteRequirement>> = ROUTE_REQUIREMENTS
): boolean {
  if (VISITOR_OPEN_PATHS.some((open) => pathname === open || pathname.startsWith(`${open}/`))) {
    return true;
  }
  return table[tabbedPageFor(pathname)?.base ?? pagePathFor(pathname)] === VISITOR;
}

export function hasVisitorPage(path: string): boolean {
  return isVisitorPath(path) || VISITOR_OPEN_PATHS.some((open) => open.startsWith(`${path}/`));
}

export function useVisitorMode(): boolean {
  return useCharacterCountOrLoading() === 0;
}

export function useHasCharacter(): boolean {
  return (useCharacterCountOrLoading() ?? 0) > 0;
}

export function visitorLocked(visitor: boolean, path: string, scopeLocked: boolean): boolean {
  return visitor ? !hasVisitorPage(path) : scopeLocked;
}

export function lockedTipKey(visitor: boolean): string {
  return visitor ? 'nav.visitorLocked' : 'reauth.navLocked';
}
