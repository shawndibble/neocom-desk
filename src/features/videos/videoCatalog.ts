export const EMBED_IFRAME_PROPS = {
  allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
  allowFullScreen: true,
  referrerPolicy: 'strict-origin-when-cross-origin',
} as const;

export function videoEmbedUrl(youtubeId: string, startSeconds = 0): string {
  const start = startSeconds > 0 ? `&start=${Math.floor(startSeconds)}` : '';
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeId)}?autoplay=1&rel=0&playsinline=1${start}`;
}

export const PROMO_VIDEO = {
  youtubeId: 'gIEbYbJ4b3k',
  duration: '1:38',
} as const;

export const TOUR_VIDEOS = {
  evening: { youtubeId: 'GGYrxM6qMho', duration: '5:40' },
  undock: { youtubeId: 'TrZTghXJmkA', duration: '3:23' },
  industry: { youtubeId: 'rOPpdivF4nI', duration: '3:27' },
  corp: { youtubeId: 'vKHBrUn08vE', duration: '2:58' },
  skills: { youtubeId: 'U9C_DQLyamw', duration: '5:14' },
  alerts: { youtubeId: 'ZxhoqlwiyLs', duration: '3:34' },
  moons: { youtubeId: '59vxvHWUxG4', duration: '4:40' },
  pi: { youtubeId: 'J4azr0rVOyk', duration: '6:17' },
  lpLoot: { youtubeId: 'MQYA4Ot8wZQ', duration: '4:52' },
  moving: { youtubeId: 'G3K8n-_7tvg', duration: '5:04' },
  communities: { youtubeId: 'V9v3aKfo5Oo', duration: '5:11' },
} as const satisfies Record<string, { youtubeId: string; duration: string }>;

export type TourVideoId = keyof typeof TOUR_VIDEOS;
export type LibraryVideoId = 'promo' | TourVideoId;

export function libraryVideo(id: LibraryVideoId): { youtubeId: string; duration: string } {
  return id === 'promo' ? PROMO_VIDEO : TOUR_VIDEOS[id];
}

export function videoTitleKey(id: LibraryVideoId): string {
  return id === 'promo' ? 'login.video.playerTitle' : `login.tourVideos.${id}.title`;
}

export const VIDEO_GROUPS = [
  { id: 'start', videos: ['promo', 'evening'] },
  { id: 'trade', videos: ['lpLoot'] },
  { id: 'build', videos: ['industry', 'pi', 'moons'] },
  { id: 'fly', videos: ['undock', 'skills', 'moving'] },
  { id: 'corp', videos: ['corp'] },
  { id: 'social', videos: ['alerts', 'communities'] },
] as const satisfies readonly { id: string; videos: readonly LibraryVideoId[] }[];

export type PageVideoChapter =
  | 'fittings'
  | 'skills'
  | 'industry'
  | 'pi'
  | 'move'
  | 'lpStore'
  | 'moons'
  | 'communities'
  | 'notifications';

export interface PageVideo {
  readonly chapter: PageVideoChapter;
  readonly video: TourVideoId;
  readonly start: number;
  readonly paths: readonly string[];
}

export const PAGE_VIDEOS: readonly PageVideo[] = [
  { chapter: 'fittings', video: 'undock', start: 32, paths: ['/ships', '/ships/fittings/*'] },
  { chapter: 'skills', video: 'skills', start: 39, paths: ['/skills/plans/*'] },
  { chapter: 'industry', video: 'industry', start: 16, paths: ['/industry/*'] },
  { chapter: 'pi', video: 'pi', start: 29, paths: ['/planetary-industry/*'] },
  { chapter: 'move', video: 'moving', start: 85, paths: ['/assets/move/*'] },
  { chapter: 'lpStore', video: 'lpLoot', start: 181, paths: ['/wallet/lp-store/*'] },
  { chapter: 'moons', video: 'corp', start: 132, paths: ['/corp/moons/*'] },
  { chapter: 'communities', video: 'communities', start: 0, paths: ['/communities/*'] },
  { chapter: 'notifications', video: 'alerts', start: 128, paths: ['/settings/notifications'] },
];

function matches(pattern: string, pathname: string): boolean {
  if (!pattern.endsWith('/*')) return pathname === pattern;
  const base = pattern.slice(0, -2);
  return pathname === base || pathname.startsWith(`${base}/`);
}

export function pageVideoFor(pathname: string): PageVideo | undefined {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return PAGE_VIDEOS.find((entry) => entry.paths.some((pattern) => matches(pattern, path)));
}
