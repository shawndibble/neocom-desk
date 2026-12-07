import { TOUR_VIDEOS, VIDEO_GROUPS, libraryVideo, type LibraryVideoId } from './videoCatalog';

export const HELP_VIDEOS_URL = 'https://data.neocomdesk.com/help-videos/videos.json';
const READ_TIMEOUT_MS = 20_000;

export interface ListedVideo {
  readonly youtubeId: string;
  readonly name: string;
  readonly summary: string | null;
  readonly duration: string;
}

export interface ListedVideoGroup {
  readonly key: string;
  readonly title: string;
  readonly videos: readonly ListedVideo[];
}

interface FeedVideo {
  youtubeId: string;
  title: string;
  name: string | null;
  summary: string | null;
  duration: string;
}

export interface HelpVideoFeed {
  sections: { title: string; videos: FeedVideo[] }[];
}

type Translate = (key: string) => string;

function isString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function optionalString(value: unknown): string | null {
  return isString(value) ? value : null;
}

function parseVideo(value: unknown): FeedVideo | null {
  if (value === null || typeof value !== 'object') return null;
  const video = value as Record<string, unknown>;
  if (!isString(video.youtubeId) || !isString(video.title) || !isString(video.duration)) {
    return null;
  }
  return {
    youtubeId: video.youtubeId,
    title: video.title,
    name: optionalString(video.name),
    summary: optionalString(video.summary),
    duration: video.duration,
  };
}

export function parseHelpVideoFeed(body: unknown): HelpVideoFeed | null {
  if (body === null || typeof body !== 'object') return null;
  const sections = (body as { sections?: unknown }).sections;
  if (!Array.isArray(sections)) return null;
  const parsed = sections.flatMap((section: unknown) => {
    if (section === null || typeof section !== 'object') return [];
    const { title, videos } = section as { title?: unknown; videos?: unknown };
    if (!isString(title) || !Array.isArray(videos)) return [];
    const listed = videos.flatMap((video: unknown) => parseVideo(video) ?? []);
    return listed.length > 0 ? [{ title, videos: listed }] : [];
  });
  return parsed.length > 0 ? { sections: parsed } : null;
}

export async function loadHelpVideoFeed(): Promise<HelpVideoFeed | null> {
  try {
    const response = await fetch(HELP_VIDEOS_URL, { signal: AbortSignal.timeout(READ_TIMEOUT_MS) });
    if (!response.ok) return null;
    return parseHelpVideoFeed(await response.json());
  } catch {
    return null;
  }
}

const CURATED_IDS: readonly LibraryVideoId[] = [
  'promo',
  ...(Object.keys(TOUR_VIDEOS) as (keyof typeof TOUR_VIDEOS)[]),
];

function curatedId(youtubeId: string): LibraryVideoId | undefined {
  return CURATED_IDS.find((id) => libraryVideo(id).youtubeId === youtubeId);
}

function curatedVideo(id: LibraryVideoId, t: Translate): ListedVideo {
  return {
    youtubeId: libraryVideo(id).youtubeId,
    name: t(`videos.library.${id}.name`),
    summary: t(`videos.library.${id}.summary`),
    duration: libraryVideo(id).duration,
  };
}

export function helpVideoGroups(feed: HelpVideoFeed | null, t: Translate): ListedVideoGroup[] {
  if (!feed) {
    return VIDEO_GROUPS.map((group) => ({
      key: group.id,
      title: t(`videos.groups.${group.id}`),
      videos: group.videos.map((id) => curatedVideo(id, t)),
    }));
  }
  return feed.sections.map((section, index) => ({
    key: `${index}-${section.title}`,
    title: section.title,
    videos: section.videos.map((video) => {
      const id = curatedId(video.youtubeId);
      const curated = id ? curatedVideo(id, t) : null;
      return {
        youtubeId: video.youtubeId,
        name: video.name ?? curated?.name ?? video.title,
        summary: video.summary ?? curated?.summary ?? null,
        duration: video.duration,
      };
    }),
  }));
}
