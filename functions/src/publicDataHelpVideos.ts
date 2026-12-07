import { ESI_USER_AGENT } from './esiClient.js';
import { isRecord } from './guards.js';
import { createR2Put, r2ConfigFromEnv, type R2Put } from './r2Client.js';

export const HELP_VIDEOS_R2_KEY = 'help-videos/videos.json';
export const YOUTUBE_CHANNEL_HANDLE = 'neocomdesk';
const API = 'https://www.googleapis.com/youtube/v3';
const PAGE_SIZE = 50;
const HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'public, max-age=3600',
};

export interface HelpVideo {
  youtubeId: string;
  title: string;
  name: string | null;
  summary: string | null;
  duration: string;
}

export interface HelpVideoSection {
  title: string;
  videos: HelpVideo[];
}

export interface PublicHelpVideosDeps {
  put: R2Put;
  apiKey: string;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

type ListYouTube = (path: string, params: Record<string, string>) => Promise<unknown[] | null>;

export function descriptionLine(description: string, label: string): string | null {
  const pattern = new RegExp(`^\\s*${label}:[ \\t]*(.+?)\\s*$`, 'im');
  return pattern.exec(description)?.[1] ?? null;
}

export function formatDuration(iso: string): string | null {
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  if (!match) return null;
  const [hours, minutes, seconds] = match.slice(1).map((part) => Number(part ?? 0));
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
}

function field(value: unknown, key: string): unknown {
  return isRecord(value) ? value[key] : undefined;
}

function stringField(value: unknown, key: string): string {
  const found = field(value, key);
  return typeof found === 'string' ? found : '';
}

function youtubeLister(fetchImpl: typeof fetch, apiKey: string): ListYouTube {
  return async (path, params) => {
    const items: unknown[] = [];
    let pageToken = '';
    do {
      const query = new URLSearchParams({ ...params, key: apiKey });
      if (pageToken) query.set('pageToken', pageToken);
      const response = await fetchImpl(`${API}/${path}?${query}`, {
        headers: { Accept: 'application/json', 'User-Agent': ESI_USER_AGENT },
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) return null;
      const body: unknown = await response.json().catch(() => null);
      const page = field(body, 'items');
      if (!Array.isArray(page)) return null;
      items.push(...page);
      pageToken = stringField(body, 'nextPageToken');
    } while (pageToken);
    return items;
  };
}

function toHelpVideo(item: unknown): HelpVideo | null {
  const status = field(item, 'status');
  if (field(status, 'privacyStatus') !== 'public' || field(status, 'embeddable') === false) {
    return null;
  }
  const duration = formatDuration(stringField(field(item, 'contentDetails'), 'duration'));
  const youtubeId = stringField(item, 'id');
  if (!duration || !youtubeId) return null;
  const snippet = field(item, 'snippet');
  const description = stringField(snippet, 'description');
  return {
    youtubeId,
    title: stringField(snippet, 'title'),
    name: descriptionLine(description, 'App name'),
    summary: descriptionLine(description, 'App summary'),
    duration,
  };
}

function markedPlaylists(playlists: unknown[]): { id: string; title: string }[] {
  return playlists
    .map((item) => {
      const snippet = field(item, 'snippet');
      const description = stringField(snippet, 'description');
      return {
        id: stringField(item, 'id'),
        title: descriptionLine(description, 'App name') ?? stringField(snippet, 'title'),
        order: Number(descriptionLine(description, 'App order')),
      };
    })
    .filter((playlist) => playlist.id && Number.isFinite(playlist.order) && playlist.order > 0)
    .sort((a, b) => a.order - b.order)
    .map(({ id, title }) => ({ id, title }));
}

async function playlistVideos(list: ListYouTube, playlistId: string): Promise<HelpVideo[] | null> {
  const entries = await list('playlistItems', {
    part: 'contentDetails',
    playlistId,
    maxResults: String(PAGE_SIZE),
  });
  if (!entries) return null;
  const ids = [
    ...new Set(entries.map((entry) => stringField(field(entry, 'contentDetails'), 'videoId'))),
  ].filter(Boolean);
  const videos = new Map<string, HelpVideo>();
  for (let start = 0; start < ids.length; start += PAGE_SIZE) {
    const found = await list('videos', {
      part: 'snippet,contentDetails,status',
      id: ids.slice(start, start + PAGE_SIZE).join(','),
    });
    if (!found) return null;
    for (const video of found.flatMap((item) => toHelpVideo(item) ?? [])) {
      videos.set(video.youtubeId, video);
    }
  }
  return ids.flatMap((id) => videos.get(id) ?? []);
}

export async function publishHelpVideos(deps: PublicHelpVideosDeps): Promise<boolean> {
  const list = youtubeLister(deps.fetchImpl ?? fetch, deps.apiKey);
  const channels = await list('channels', { part: 'id', forHandle: YOUTUBE_CHANNEL_HANDLE });
  const channelId = stringField(channels?.[0], 'id');
  if (!channelId) return false;
  const playlists = await list('playlists', {
    part: 'snippet',
    channelId,
    maxResults: String(PAGE_SIZE),
  });
  if (!playlists) return false;
  const marked = markedPlaylists(playlists);
  const listed = await Promise.all(marked.map((playlist) => playlistVideos(list, playlist.id)));
  if (listed.some((videos) => videos === null)) return false;
  const sections: HelpVideoSection[] = marked.flatMap((playlist, index) => {
    const videos = listed[index] ?? [];
    return videos.length > 0 ? [{ title: playlist.title, videos }] : [];
  });
  if (sections.length === 0) return false;
  await deps.put(
    HELP_VIDEOS_R2_KEY,
    JSON.stringify({ sections, updatedAt: (deps.now ?? Date.now)() }),
    HEADERS
  );
  return true;
}

export async function runPublicHelpVideos(env: Record<string, string | undefined>): Promise<void> {
  const apiKey = env.YOUTUBE_API_KEY;
  if (!apiKey) throw new Error('Help videos: YOUTUBE_API_KEY is not set');
  const written = await publishHelpVideos({ put: createR2Put(r2ConfigFromEnv(env)), apiKey });
  if (!written) {
    throw new Error('Help videos: no marked playlist with a public video; nothing published');
  }
}
