import { describe, expect, it, vi } from 'vitest';
import {
  HELP_VIDEOS_R2_KEY,
  descriptionLine,
  formatDuration,
  publishHelpVideos,
} from './publicDataHelpVideos.js';

const NOW = Date.UTC(2026, 11, 7, 12);

interface Fixture {
  playlists: { id: string; title: string; description: string }[];
  items: Record<string, string[]>;
  videos: Record<
    string,
    {
      title: string;
      description: string;
      duration: string;
      privacy: string;
      embeddable?: boolean;
    }
  >;
}

function youtube(fixture: Fixture, failPath?: string): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    const path = url.pathname.split('/').pop();
    if (path === failPath) return new Response('', { status: 403 });
    if (path === 'channels') return Response.json({ items: [{ id: 'UC123' }] });
    if (path === 'playlists') {
      return Response.json({
        items: fixture.playlists.map((playlist) => ({
          id: playlist.id,
          snippet: { title: playlist.title, description: playlist.description },
        })),
      });
    }
    if (path === 'playlistItems') {
      const ids = fixture.items[url.searchParams.get('playlistId') ?? ''] ?? [];
      return Response.json({ items: ids.map((videoId) => ({ contentDetails: { videoId } })) });
    }
    const ids = (url.searchParams.get('id') ?? '').split(',');
    return Response.json({
      items: ids.flatMap((id) => {
        const video = fixture.videos[id];
        if (!video) return [];
        return [
          {
            id,
            snippet: { title: video.title, description: video.description },
            contentDetails: { duration: video.duration },
            status: { privacyStatus: video.privacy, embeddable: video.embeddable ?? true },
          },
        ];
      }),
    });
  }) as typeof fetch;
}

const FIXTURE: Fixture = {
  playlists: [
    { id: 'PLtrade', title: 'Trading in EVE Online', description: 'App order: 2\nApp name: Trade' },
    { id: 'PLstart', title: 'Start here', description: 'Where to begin.\nApp order: 1' },
    { id: 'PLother', title: 'Not in the app', description: 'Just a playlist' },
  ],
  items: {
    PLstart: ['promo', 'clip'],
    PLtrade: ['run', 'later', 'noEmbed'],
    PLother: ['promo'],
  },
  videos: {
    promo: {
      title: 'Promo',
      description: 'App name: The quick tour',
      duration: 'PT1M38S',
      privacy: 'public',
    },
    clip: { title: 'Page clip', description: '', duration: 'PT50S', privacy: 'unlisted' },
    run: {
      title: 'EVE Online trading: Amarr to Jita in a Mastodon',
      description: "Intro.\n\nApp name: A trader's run\nApp summary: Haul a load to Jita.\n",
      duration: 'PT6M17S',
      privacy: 'public',
    },
    noEmbed: {
      title: 'No embed',
      description: '',
      duration: 'PT2M',
      privacy: 'public',
      embeddable: false,
    },
    later: { title: 'Scheduled', description: '', duration: 'PT5M', privacy: 'private' },
  },
};

describe('publishHelpVideos', () => {
  it('publishes the marked playlists in order, with only their public videos', async () => {
    const put = vi.fn(async () => {});
    const wrote = await publishHelpVideos({
      put,
      apiKey: 'key',
      fetchImpl: youtube(FIXTURE),
      now: () => NOW,
    });
    expect(wrote).toBe(true);
    expect(put).toHaveBeenCalledWith(
      HELP_VIDEOS_R2_KEY,
      JSON.stringify({
        sections: [
          {
            title: 'Start here',
            videos: [
              {
                youtubeId: 'promo',
                title: 'Promo',
                name: 'The quick tour',
                summary: null,
                duration: '1:38',
              },
            ],
          },
          {
            title: 'Trade',
            videos: [
              {
                youtubeId: 'run',
                title: 'EVE Online trading: Amarr to Jita in a Mastodon',
                name: "A trader's run",
                summary: 'Haul a load to Jita.',
                duration: '6:17',
              },
            ],
          },
        ],
        updatedAt: NOW,
      }),
      expect.objectContaining({ 'Cache-Control': 'public, max-age=3600' })
    );
  });

  it('publishes nothing when the API fails or no playlist is marked', async () => {
    const put = vi.fn();
    for (const failPath of ['channels', 'playlists', 'playlistItems', 'videos']) {
      expect(
        await publishHelpVideos({ put, apiKey: 'key', fetchImpl: youtube(FIXTURE, failPath) })
      ).toBe(false);
    }
    expect(
      await publishHelpVideos({
        put,
        apiKey: 'key',
        fetchImpl: youtube({ ...FIXTURE, playlists: [FIXTURE.playlists[2]] }),
      })
    ).toBe(false);
    expect(put).not.toHaveBeenCalled();
  });
});

describe('descriptionLine', () => {
  it('reads a labelled line anywhere in a description', () => {
    expect(descriptionLine('Intro\napp name:  Move house \nMore', 'App name')).toBe('Move house');
    expect(descriptionLine('No label here', 'App name')).toBeNull();
  });
});

describe('formatDuration', () => {
  it.each([
    ['PT6M17S', '6:17'],
    ['PT50S', '0:50'],
    ['PT5M', '5:00'],
    ['PT1H2M3S', '1:02:03'],
    ['P1D', null],
  ])('formats %s as %s', (iso, expected) => {
    expect(formatDuration(iso)).toBe(expected);
  });
});
