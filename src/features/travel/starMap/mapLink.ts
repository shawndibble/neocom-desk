import { DEFAULT_AREA_RADIUS } from '@/engine/starMap/markedArea';

export interface MapLinkState {
  colorBy: string;
  system: number | null;
  region: number | null;
  view: string;
  area?: { centreId: number; radius: number } | null;
}

export const PUBLIC_MAP_PATH = '/share/map';

export function publicMapLink(base: string, state: MapLinkState): string {
  const params = new URLSearchParams({ colorBy: state.colorBy });
  if (state.system !== null) params.set('system', String(state.system));
  if (state.region !== null) params.set('region', String(state.region));
  if (state.view !== '2d') params.set('view', state.view);
  if (state.area) {
    params.set('area', String(state.area.centreId));
    if (state.area.radius !== DEFAULT_AREA_RADIUS)
      params.set('areaJumps', String(state.area.radius));
  }
  return `${base}${PUBLIC_MAP_PATH}?${params}`;
}
