import { useCharacterCountOrLoading } from '@/features/character/useCharacters';
import { tabPath, type PageTabs } from '@/lib/pageTabs';
import { pagePathFor } from './pagePathFor';
import { tabbedPageFor } from './pageTabs';
import {
  ROUTE_REQUIREMENTS,
  VISITOR,
  VISITOR_OPEN_PREFIXES,
  type RouteRequirement,
} from './routeScopes';

function isWithin(base: string, pathname: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`);
}

export function isVisitorPath(
  pathname: string,
  table: Readonly<Record<string, RouteRequirement>> = ROUTE_REQUIREMENTS
): boolean {
  if (VISITOR_OPEN_PREFIXES.some((open) => isWithin(open, pathname))) return true;
  return table[tabbedPageFor(pathname)?.base ?? pagePathFor(pathname)] === VISITOR;
}

export function hasVisitorOpenTab(path: string): boolean {
  return isVisitorPath(path) || VISITOR_OPEN_PREFIXES.some((open) => isWithin(path, open));
}

export function visitorLandingTab(page: PageTabs): string | null {
  if (isVisitorPath(tabPath(page, page.defaultTab))) return null;
  return page.tabs.find((tab) => isVisitorPath(tabPath(page, tab.id)))?.id ?? null;
}

export function useVisitorMode(): boolean {
  return useCharacterCountOrLoading() === 0;
}

export function useHasCharacter(): boolean {
  return (useCharacterCountOrLoading() ?? 0) > 0;
}

export function visitorLocked(visitor: boolean, path: string, scopeLocked: boolean): boolean {
  return visitor ? !hasVisitorOpenTab(path) : scopeLocked;
}

export function lockedTipKey(visitor: boolean): string {
  return visitor ? 'nav.visitorLocked' : 'reauth.navLocked';
}
