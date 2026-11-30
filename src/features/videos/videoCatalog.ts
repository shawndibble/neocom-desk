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

export const TIP_VIDEOS = {
  improveFit: { youtubeId: 'e7zdlVYVnbE', duration: '1:19' },
  nearestSeller: { youtubeId: '6tiFh1KgYxQ', duration: '0:55' },
  pasteAnything: { youtubeId: 'NKdwCxvoX_k', duration: '0:57' },
  compareFits: { youtubeId: 'DiRkFsCABKQ', duration: '0:42' },
  npcStandings: { youtubeId: 'raqSNTii7-0', duration: '0:47' },
  fastestClone: { youtubeId: 'ceMU2tvg3uM', duration: '0:39' },
} as const satisfies Record<string, { youtubeId: string; duration: string }>;

export type TourVideoId = keyof typeof TOUR_VIDEOS;
export type TipVideoId = keyof typeof TIP_VIDEOS;
export type GuideVideoId = TourVideoId | TipVideoId;
export type LibraryVideoId = 'promo' | GuideVideoId;

const GUIDE_VIDEOS: Record<GuideVideoId, { youtubeId: string; duration: string }> = {
  ...TOUR_VIDEOS,
  ...TIP_VIDEOS,
};

function isTip(id: LibraryVideoId): id is TipVideoId {
  return id in TIP_VIDEOS;
}

export function libraryVideo(id: LibraryVideoId): { youtubeId: string; duration: string } {
  return id === 'promo' ? PROMO_VIDEO : GUIDE_VIDEOS[id];
}

export function videoTitleKey(id: LibraryVideoId): string {
  if (id === 'promo') return 'login.video.playerTitle';
  return isTip(id) ? `videos.library.${id}.name` : `login.tourVideos.${id}.title`;
}

export const VIDEO_GROUPS = [
  { id: 'start', videos: ['promo', 'evening'] },
  { id: 'trade', videos: ['lpLoot'] },
  { id: 'build', videos: ['industry', 'pi', 'moons'] },
  { id: 'fly', videos: ['undock', 'skills', 'moving'] },
  { id: 'corp', videos: ['corp'] },
  { id: 'social', videos: ['alerts', 'communities'] },
  {
    id: 'tips',
    videos: [
      'pasteAnything',
      'nearestSeller',
      'improveFit',
      'compareFits',
      'fastestClone',
      'npcStandings',
    ],
  },
] as const satisfies readonly { id: string; videos: readonly LibraryVideoId[] }[];

export const LOGIN_VIDEOS: readonly LibraryVideoId[] = VIDEO_GROUPS.flatMap((group) =>
  group.videos.filter((id) => !isTip(id))
);

export type PageVideoChapter =
  | 'fittings'
  | 'skills'
  | 'industry'
  | 'pi'
  | 'move'
  | 'lpStore'
  | 'moons'
  | 'communities'
  | 'notifications'
  | TipVideoId;

export interface PageVideo {
  readonly chapter: PageVideoChapter;
  readonly video: GuideVideoId;
  readonly start: number;
}

export interface PageVideos {
  readonly paths: readonly string[];
  readonly videos: readonly PageVideo[];
}

function tip(video: TipVideoId): PageVideo {
  return { chapter: video, video, start: 0 };
}

export const PAGE_VIDEOS: readonly PageVideos[] = [
  { paths: ['/ships/fittings/compare'], videos: [tip('compareFits')] },
  {
    paths: ['/ships', '/ships/fittings/*'],
    videos: [{ chapter: 'fittings', video: 'undock', start: 32 }, tip('improveFit')],
  },
  { paths: ['/skills/plans/*'], videos: [{ chapter: 'skills', video: 'skills', start: 39 }] },
  { paths: ['/industry/*'], videos: [{ chapter: 'industry', video: 'industry', start: 16 }] },
  { paths: ['/planetary-industry/*'], videos: [{ chapter: 'pi', video: 'pi', start: 29 }] },
  { paths: ['/assets/move/*'], videos: [{ chapter: 'move', video: 'moving', start: 85 }] },
  { paths: ['/wallet/lp-store/*'], videos: [{ chapter: 'lpStore', video: 'lpLoot', start: 181 }] },
  { paths: ['/corp/moons/*'], videos: [{ chapter: 'moons', video: 'corp', start: 132 }] },
  {
    paths: ['/communities/*'],
    videos: [{ chapter: 'communities', video: 'communities', start: 0 }],
  },
  {
    paths: ['/settings/notifications'],
    videos: [{ chapter: 'notifications', video: 'alerts', start: 128 }],
  },
  { paths: ['/market', '/market/browser/*'], videos: [tip('nearestSeller')] },
  { paths: ['/market/appraisal/*'], videos: [tip('pasteAnything')] },
  { paths: ['/contacts/standings/*'], videos: [tip('npcStandings')] },
  { paths: ['/clones/*'], videos: [tip('fastestClone')] },
];

function matches(pattern: string, pathname: string): boolean {
  if (!pattern.endsWith('/*')) return pathname === pattern;
  const base = pattern.slice(0, -2);
  return pathname === base || pathname.startsWith(`${base}/`);
}

export function pageVideosFor(pathname: string): readonly PageVideo[] {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return (
    PAGE_VIDEOS.find((page) => page.paths.some((pattern) => matches(pattern, path)))?.videos ?? []
  );
}
