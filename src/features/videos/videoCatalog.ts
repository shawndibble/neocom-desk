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
  undock: { youtubeId: 'Z207CMwRzOs', duration: '4:43' },
  industry: { youtubeId: 'rOPpdivF4nI', duration: '3:27' },
  corp: { youtubeId: 'vKHBrUn08vE', duration: '2:58' },
  skills: { youtubeId: '2QDZBIaLncE', duration: '5:14' },
  alerts: { youtubeId: 'ZxhoqlwiyLs', duration: '3:34' },
  moons: { youtubeId: '59vxvHWUxG4', duration: '4:40' },
  pi: { youtubeId: 'J4azr0rVOyk', duration: '6:17' },
  lpLoot: { youtubeId: 'MQYA4Ot8wZQ', duration: '4:52' },
  moving: { youtubeId: 'G3K8n-_7tvg', duration: '5:04' },
  communities: { youtubeId: '-TUwYkRWovc', duration: '5:11' },
} as const satisfies Record<string, { youtubeId: string; duration: string }>;

export const TIP_VIDEOS = {
  improveFit: { youtubeId: '9YhJXdjT-4c', duration: '1:09' },
  fixFit: { youtubeId: 'zfoXnkwP_xg', duration: '1:02' },
  nearestSeller: { youtubeId: 'DhMa2G8lQc4', duration: '0:50' },
  pasteAnything: { youtubeId: 'EfLcPtAz18U', duration: '0:52' },
  compareFits: { youtubeId: '7sqOD1otHBs', duration: '0:36' },
  npcStandings: { youtubeId: 'rNe-EdfygPs', duration: '0:42' },
  fastestClone: { youtubeId: '38x47nMkKwQ', duration: '0:33' },
  lpStore: { youtubeId: 'vtsTPKpaxos', duration: '0:58' },
  appraisal: { youtubeId: 'hk747QL8PXE', duration: '1:29' },
  marketOrders: { youtubeId: 'mCu17sVlewE', duration: '0:55' },
  contractSearch: { youtubeId: 'F71mUq0l66k', duration: '0:56' },
  moveAssets: { youtubeId: 'nm7MJeO0L3w', duration: '0:53' },
  routeSafety: { youtubeId: 'RjoT03AgVuE', duration: '1:02' },
  starMap: { youtubeId: 'OiL1zpz8x8I', duration: '1:13' },
  miningSurvey: { youtubeId: 'j3cegFLuzKw', duration: '1:02' },
  srpClaim: { youtubeId: '6sM6RC0LZPk', duration: '0:30' },
  corpTaxBook: { youtubeId: 'fNW54Q7SAA8', duration: '0:56' },
  corpVetting: { youtubeId: 'FTf0GZxO5Xo', duration: '1:01' },
  corpSrp: { youtubeId: 'DE818KgUtf4', duration: '0:39' },
  corpStructures: { youtubeId: 'f-mtyboxZvA', duration: '0:51' },
  overview: { youtubeId: 'B2Le1ZVopU8', duration: '0:50' },
  myContracts: { youtubeId: 'r8Y6wF9Jza8', duration: '1:00' },
  assetItems: { youtubeId: 'R_3I5bbit3c', duration: '0:54' },
  assetShips: { youtubeId: 'fsLjRUpE6A0', duration: '0:26' },
  walletJournal: { youtubeId: 'kixpsBxZHDw', duration: '0:48' },
  marketStock: { youtubeId: '2exuo3shecg', duration: '0:59' },
  haulingRun: { youtubeId: 'uKnH9D5tNyY', duration: '1:00' },
  pilotLookup: { youtubeId: 'oaEz1mLJjDM', duration: '0:52' },
  shipTree: { youtubeId: 'KKoIPALmNlE', duration: '0:44' },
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
      'overview',
      'pasteAnything',
      'nearestSeller',
      'appraisal',
      'marketOrders',
      'marketStock',
      'haulingRun',
      'lpStore',
      'contractSearch',
      'myContracts',
      'walletJournal',
      'improveFit',
      'fixFit',
      'compareFits',
      'shipTree',
      'fastestClone',
      'npcStandings',
      'routeSafety',
      'starMap',
      'pilotLookup',
      'assetItems',
      'assetShips',
      'moveAssets',
      'miningSurvey',
      'srpClaim',
      'corpTaxBook',
      'corpVetting',
      'corpSrp',
      'corpStructures',
    ],
  },
] as const satisfies readonly { id: string; videos: readonly LibraryVideoId[] }[];

export const LOGIN_VIDEOS: readonly LibraryVideoId[] = VIDEO_GROUPS.flatMap((group) =>
  group.videos.filter((id) => !isTip(id))
);

export type PageVideoChapter =
  'skills' | 'industry' | 'pi' | 'communities' | 'notifications' | TipVideoId;

export function chapterTitleKey(chapter: PageVideoChapter): string {
  return chapter in TIP_VIDEOS
    ? `videos.library.${chapter}.name`
    : `videos.page.chapters.${chapter}`;
}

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
  { paths: ['/overview'], videos: [tip('overview')] },
  { paths: ['/ships/fittings/compare'], videos: [tip('compareFits')] },
  { paths: ['/ships/fittings/edit/*'], videos: [tip('improveFit'), tip('fixFit')] },
  { paths: ['/ships', '/ships/fittings/*'], videos: [tip('improveFit')] },
  { paths: ['/ships/tree/*'], videos: [tip('shipTree')] },
  { paths: ['/skills/plans/*'], videos: [{ chapter: 'skills', video: 'skills', start: 0 }] },
  { paths: ['/industry/*'], videos: [{ chapter: 'industry', video: 'industry', start: 0 }] },
  { paths: ['/planetary-industry/*'], videos: [{ chapter: 'pi', video: 'pi', start: 0 }] },
  {
    paths: ['/communities/*'],
    videos: [{ chapter: 'communities', video: 'communities', start: 0 }],
  },
  {
    paths: ['/settings/notifications'],
    videos: [{ chapter: 'notifications', video: 'alerts', start: 0 }],
  },
  { paths: ['/market', '/market/browser/*'], videos: [tip('nearestSeller')] },
  { paths: ['/contacts/standings/*'], videos: [tip('npcStandings')] },
  { paths: ['/clones/*'], videos: [tip('fastestClone')] },
  { paths: ['/market/appraisal/*'], videos: [tip('appraisal')] },
  { paths: ['/market/orders/*'], videos: [tip('marketOrders')] },
  { paths: ['/market/stock/*'], videos: [tip('marketStock')] },
  { paths: ['/market/hauling/*'], videos: [tip('haulingRun')] },
  { paths: ['/wallet/journal/*'], videos: [tip('walletJournal')] },
  { paths: ['/wallet/lp-store/*'], videos: [tip('lpStore')] },
  { paths: ['/contracts/search/*'], videos: [tip('contractSearch')] },
  { paths: ['/contracts', '/contracts/history/*'], videos: [tip('myContracts')] },
  { paths: ['/assets/move/*'], videos: [tip('moveAssets')] },
  { paths: ['/assets', '/assets/items/*'], videos: [tip('assetItems')] },
  { paths: ['/assets/ships/*'], videos: [tip('assetShips')] },
  { paths: ['/travel/map/*'], videos: [tip('starMap')] },
  { paths: ['/travel/pilot/*'], videos: [tip('pilotLookup')] },
  { paths: ['/travel', '/travel/route/*'], videos: [tip('routeSafety')] },
  { paths: ['/mining/*'], videos: [tip('miningSurvey')] },
  { paths: ['/srp/*'], videos: [tip('srpClaim')] },
  { paths: ['/corp/moons/*'], videos: [tip('corpTaxBook')] },
  { paths: ['/corp/vetting/*'], videos: [tip('corpVetting')] },
  { paths: ['/corp/srp/*'], videos: [tip('corpSrp')] },
  { paths: ['/corp/structures/*'], videos: [tip('corpStructures')] },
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
