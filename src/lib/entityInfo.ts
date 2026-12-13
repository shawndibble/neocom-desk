import { isId, isPlainRecord } from '@/engine/guards';

export type EntityInfoKind =
  'character' | 'corporation' | 'alliance' | 'faction' | 'skill' | 'type' | 'place' | 'killmail';

export interface EntityInfoTarget {
  kind: EntityInfoKind;
  id: number;
  itemId?: number;
  hash?: string;
}

const ENTITY_INFO_PARAM = 'info';
const INFO_TAB_PARAM = 'infoTab';
const INFO_TAB_PATTERN = /^[a-z]+$/;

const INFO_PATTERN =
  /^(character|corporation|alliance|faction|skill|type|place|killmail)-(\d+)(?:-([A-Za-z0-9]+))?$/;

function positiveId(raw: string): number | null {
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function formatEntityInfo({ kind, id, itemId, hash }: EntityInfoTarget): string {
  const suffix = kind === 'type' ? itemId : kind === 'killmail' ? hash : undefined;
  return suffix === undefined ? `${kind}-${id}` : `${kind}-${id}-${suffix}`;
}

export function parseEntityInfo(search: string): EntityInfoTarget | null {
  const raw = new URLSearchParams(search).get(ENTITY_INFO_PARAM);
  const match = raw === null ? null : INFO_PATTERN.exec(raw);
  if (!match) return null;
  const kind = match[1] as EntityInfoKind;
  const id = positiveId(match[2]!);
  if (id === null) return null;
  if (match[3] === undefined) return { kind, id };
  if (kind === 'killmail') return { kind, id, hash: match[3] };
  const itemId = kind === 'type' ? positiveId(match[3]) : null;
  return itemId === null ? null : { kind, id, itemId };
}

export function entityInfoHref(
  location: { pathname: string; search: string },
  target: EntityInfoTarget
): string {
  const params = new URLSearchParams(location.search);
  params.set(ENTITY_INFO_PARAM, formatEntityInfo(target));
  params.delete(INFO_TAB_PARAM);
  return `${location.pathname}?${params.toString()}`;
}

const PAGE_LOAD = crypto.randomUUID();

export function infoDepth(state: unknown): number {
  return isPlainRecord(state) && state.infoPageLoad === PAGE_LOAD && isId(state.infoDepth)
    ? state.infoDepth
    : 1;
}

export function openedInApp(state: unknown): boolean {
  return isPlainRecord(state) && state.infoPageLoad === PAGE_LOAD && state.infoInApp === true;
}

export function entityInfoNavigation(
  location: { pathname: string; search: string; state: unknown },
  target: EntityInfoTarget
): { to: string; state: unknown; replace: boolean } {
  const to = entityInfoHref(location, target);
  const open = parseEntityInfo(location.search);
  if (open === null) {
    const state = { infoPageLoad: PAGE_LOAD, infoDepth: 1, infoInApp: true };
    return { to, state, replace: false };
  }
  if (formatEntityInfo(open) === formatEntityInfo(target)) {
    return { to, state: location.state, replace: true };
  }
  return {
    to,
    replace: false,
    state: {
      ...(isPlainRecord(location.state) ? location.state : {}),
      infoPageLoad: PAGE_LOAD,
      infoDepth: infoDepth(location.state) + 1,
    },
  };
}

export function withoutEntityInfo(search: string): string {
  const params = new URLSearchParams(search);
  params.delete(ENTITY_INFO_PARAM);
  params.delete(INFO_TAB_PARAM);
  const rest = params.toString();
  return rest === '' ? '' : `?${rest}`;
}

export function parseInfoTab(search: string): string | null {
  const raw = new URLSearchParams(search).get(INFO_TAB_PARAM);
  return raw !== null && INFO_TAB_PATTERN.test(raw) ? raw : null;
}

export function infoTabHref(
  location: { pathname: string; search: string },
  tab: string | null
): string {
  const params = new URLSearchParams(location.search);
  if (tab === null) params.delete(INFO_TAB_PARAM);
  else params.set(INFO_TAB_PARAM, tab);
  const rest = params.toString();
  return rest === '' ? location.pathname : `${location.pathname}?${rest}`;
}
