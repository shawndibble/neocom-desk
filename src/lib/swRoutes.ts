import { typeIconUrl } from '@/lib/eveImages';
import { HOLOGRAM_SKINS_URL } from '@/features/fittings/ring/hologram/skinsUrl';

const EVE_IMAGE_ORIGIN = 'https://images.evetech.net';
const SNAPSHOT_ORIGIN = 'https://data.neocomdesk.com';

export function isVersionedSdeData(
  url: URL,
  requestMode: RequestMode,
  selfOrigin: string,
  baseUrl: string
): boolean {
  return (
    requestMode !== 'navigate' &&
    url.origin === selfOrigin &&
    url.pathname.startsWith(`${baseUrl}data/`) &&
    url.searchParams.has('v')
  );
}

export function isLazyChunk(
  url: URL,
  requestMode: RequestMode,
  selfOrigin: string,
  baseUrl: string
): boolean {
  return (
    requestMode !== 'navigate' &&
    url.origin === selfOrigin &&
    url.pathname.startsWith(`${baseUrl}assets/`) &&
    /\.(js|css)$/.test(url.pathname)
  );
}

export function isShipSilhouette(url: URL, selfOrigin: string, baseUrl: string): boolean {
  return (
    url.origin === selfOrigin &&
    url.pathname.startsWith(`${baseUrl}images/ship-tree/hull/`) &&
    url.pathname.endsWith('.png')
  );
}

export function isEveTypeImage(url: URL): boolean {
  return url.origin === EVE_IMAGE_ORIGIN && url.pathname.startsWith('/types/');
}

export const ITEM_ICON_CACHE = 'offline-item-icons';
export const OFFLINE_PACK_FETCH_MODE: RequestCache = 'no-store';

export function isBrowsedTypeImage(url: URL, cacheMode: RequestCache): boolean {
  return isEveTypeImage(url) && cacheMode !== OFFLINE_PACK_FETCH_MODE;
}

export function offlineIconUrl(url: URL): string | null {
  const typeId = /^\/types\/(\d+)\/icon$/.exec(url.pathname)?.[1];
  return url.origin === EVE_IMAGE_ORIGIN && typeId ? typeIconUrl(Number(typeId), 64) : null;
}

export function isEvePortraitImage(url: URL): boolean {
  return (
    url.origin === EVE_IMAGE_ORIGIN && /^\/(characters|corporations|alliances)\//.test(url.pathname)
  );
}

export function isContractSnapshotObject(url: URL): boolean {
  return (
    url.origin === SNAPSHOT_ORIGIN &&
    (url.pathname.startsWith('/contract-offers/types/') ||
      url.pathname.startsWith('/courier-contracts/rows.'))
  );
}

export function isHologramAsset(url: URL, selfOrigin: string, baseUrl: string): boolean {
  if (url.href.startsWith(`${HOLOGRAM_SKINS_URL}sets/`)) return true;
  if (url.href.startsWith(`${HOLOGRAM_SKINS_URL}decals/`)) return true;
  if (url.href.startsWith(`${HOLOGRAM_SKINS_URL}planes/`)) return true;
  if (url.href.startsWith(`${HOLOGRAM_SKINS_URL}effects/`)) return true;
  if (url.href.startsWith(`${HOLOGRAM_SKINS_URL}occlusion/`)) return true;
  if (url.href.startsWith(`${HOLOGRAM_SKINS_URL}hulls/`)) return true;
  if (url.href.startsWith(`${HOLOGRAM_SKINS_URL}normals/`)) return true;
  if (url.href.startsWith(`${HOLOGRAM_SKINS_URL}stances/`)) return true;
  return url.origin === selfOrigin && url.pathname.startsWith(`${baseUrl}hologram/`);
}

export function isHologramIndex(url: URL): boolean {
  return (
    url.href === `${HOLOGRAM_SKINS_URL}skins.json` || url.href === `${HOLOGRAM_SKINS_URL}ships.json`
  );
}
