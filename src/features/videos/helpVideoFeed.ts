import { isRecord } from '@/engine/guards';
import type { Translate } from '@/lib/translate';
import {
  VIDEO_GROUPS,
  libraryIdForYoutubeId,
  libraryVideo,
  type LibraryVideoId,
} from './videoCatalog';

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

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function optionalString(value: unknown): string | null {
  return isNonEmptyString(value) ? value : null;
}

function parseVideo(video: unknown): FeedVideo | null {
  if (!isRecord(video)) return null;
  const { youtubeId, title, duration } = video;
  if (!isNonEmptyString(youtubeId) || !isNonEmptyString(title) || !isNonEmptyString(duration)) {
    return null;
  }
  return {
    youtubeId,
    title,
    name: optionalString(video.name),
    summary: optionalString(video.summary),
    duration,
  };
}

export function parseHelpVideoFeed(body: unknown): HelpVideoFeed | null {
  if (!isRecord(body) || !Array.isArray(body.sections)) return null;
  const sections = body.sections.flatMap((section: unknown) => {
    if (!isRecord(section) || !isNonEmptyString(section.title)) return [];
    if (!Array.isArray(section.videos)) return [];
    const videos = section.videos.flatMap((video: unknown) => parseVideo(video) ?? []);
    return videos.length > 0 ? [{ title: section.title, videos }] : [];
  });
  return sections.length > 0 ? { sections } : null;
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

function curatedVideo(id: LibraryVideoId, t: Translate): ListedVideo {
  const { youtubeId, duration } = libraryVideo(id);
  return {
    youtubeId,
    name: t(`videos.library.${id}.name`),
    summary: t(`videos.library.${id}.summary`),
    duration,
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
      const id = libraryIdForYoutubeId(video.youtubeId);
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
