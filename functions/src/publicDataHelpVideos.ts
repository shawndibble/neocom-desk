import { r2ConfigFromEnv } from './publicDataActiveWars.js';
import { createR2Put, type R2Put } from './r2Client.js';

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

interface YouTubeList {
  items?: unknown[];
  nextPageToken?: string;
}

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

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export async function publishHelpVideos(deps: PublicHelpVideosDeps): Promise<boolean> {
  const fetchImpl = deps.fetchImpl ?? fetch;

  async function list(path: string, params: Record<string, string>): Promise<unknown[] | null> {
    const items: unknown[] = [];
    let pageToken = '';
    do {
      const query = new URLSearchParams({ ...params, key: deps.apiKey });
      if (pageToken) query.set('pageToken', pageToken);
      const response = await fetchImpl(`${API}/${path}?${query}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) return null;
      const body = record(await response.json().catch(() => null)) as YouTubeList;
      if (!Array.isArray(body.items)) return null;
      items.push(...body.items);
      pageToken = body.nextPageToken ?? '';
    } while (pageToken);
    return items;
  }

  const channels = await list('channels', { part: 'id', forHandle: YOUTUBE_CHANNEL_HANDLE });
  const channelId = text(record(channels?.[0]).id);
  if (!channelId) return false;

  const playlists = await list('playlists', {
    part: 'snippet',
    channelId,
    maxResults: String(PAGE_SIZE),
  });
  if (!playlists) return false;
  const marked = playlists
    .map((item) => {
      const snippet = record(record(item).snippet);
      const description = text(snippet.description);
      const order = Number(descriptionLine(description, 'App order'));
      return {
        id: text(record(item).id),
        title: descriptionLine(description, 'App name') ?? text(snippet.title),
        order,
      };
    })
    .filter((playlist) => playlist.id && Number.isFinite(playlist.order) && playlist.order > 0)
    .sort((a, b) => a.order - b.order);
  if (marked.length === 0) return false;

  const sections: HelpVideoSection[] = [];
  for (const playlist of marked) {
    const entries = await list('playlistItems', {
      part: 'contentDetails',
      playlistId: playlist.id,
      maxResults: String(PAGE_SIZE),
    });
    if (!entries) return false;
    const ids = entries
      .map((entry) => text(record(record(entry).contentDetails).videoId))
      .filter(Boolean);
    const videos = new Map<string, HelpVideo>();
    for (let start = 0; start < ids.length; start += PAGE_SIZE) {
      const found = await list('videos', {
        part: 'snippet,contentDetails,status',
        id: ids.slice(start, start + PAGE_SIZE).join(','),
      });
      if (!found) return false;
      for (const item of found) {
        const video = record(item);
        if (record(video.status).privacyStatus !== 'public') continue;
        const snippet = record(video.snippet);
        const description = text(snippet.description);
        const duration = formatDuration(text(record(video.contentDetails).duration));
        if (!duration) continue;
        videos.set(text(video.id), {
          youtubeId: text(video.id),
          title: text(snippet.title),
          name: descriptionLine(description, 'App name'),
          summary: descriptionLine(description, 'App summary'),
          duration,
        });
      }
    }
    const listed = [...new Set(ids)].flatMap((id) => videos.get(id) ?? []);
    if (listed.length > 0) sections.push({ title: playlist.title, videos: listed });
  }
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
  if (!written)
    throw new Error('Help videos: no marked playlist with a public video; nothing published');
}
