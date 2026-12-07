import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { TOUR_VIDEOS, VIDEO_GROUPS, videoEmbedUrl } from './videoCatalog';
import { VideosPanel } from './VideosPanel';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockResolvedValue(new Response('', { status: 404 }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('VideosPanel', () => {
  it('falls back to the curated groups and loads nothing before a press', async () => {
    const { container } = render(<VideosPanel />);
    expect(await screen.findByRole('region', { name: 'Build' })).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(
      VIDEO_GROUPS.reduce((count, group) => count + group.videos.length, 0)
    );
    expect(container.querySelector('iframe')).toBeNull();
  });

  it('describes each video by its own summary', async () => {
    render(<VideosPanel />);
    expect(
      await screen.findByRole('button', { name: 'Play Officer tools (2:58)' })
    ).toHaveAccessibleDescription(/structure fuel, corp hangars/i);
  });

  it('plays a picked video in a dialog and unloads it on close', async () => {
    const user = userEvent.setup();
    const { container } = render(<VideosPanel />);
    await user.click(await screen.findByRole('button', { name: 'Play Moon mining (4:40)' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.querySelector('iframe')).toHaveAttribute(
      'src',
      videoEmbedUrl(TOUR_VIDEOS.moons.youtubeId)
    );
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(container.querySelector('iframe')).toBeNull();
  });

  it('shows the published playlists once they load', async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        sections: [
          {
            title: 'Missions',
            videos: [
              {
                youtubeId: 'newVideo1',
                title: 'EVE Online: finding a level 4 agent',
                name: 'Find an agent',
                summary: 'A new video.',
                duration: '4:01',
              },
              {
                youtubeId: TOUR_VIDEOS.moons.youtubeId,
                title: 'EVE Online moon mining',
                name: null,
                summary: null,
                duration: '4:40',
              },
            ],
          },
        ],
        updatedAt: 1,
      })
    );
    render(<VideosPanel />);
    expect(await screen.findByRole('region', { name: 'Missions' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Build' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Play Find an agent (4:01)' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Play Moon mining (4:40)' })
    ).toHaveAccessibleDescription(/moon pop alert/i);
  });
});
