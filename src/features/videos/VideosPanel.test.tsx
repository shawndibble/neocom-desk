import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { TOUR_VIDEOS, VIDEO_GROUPS, videoEmbedUrl } from './videoCatalog';
import { VideosPanel } from './VideosPanel';

describe('VideosPanel', () => {
  it('groups the videos by goal and loads nothing before a press', () => {
    const { container } = render(<VideosPanel />);
    expect(screen.getByRole('region', { name: 'Build' })).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(
      VIDEO_GROUPS.reduce((count, group) => count + group.videos.length, 0)
    );
    expect(container.querySelector('iframe')).toBeNull();
  });

  it('describes each video by its own summary, even when a group shares its id', () => {
    render(<VideosPanel />);
    expect(
      screen.getByRole('button', { name: 'Play Officer tools (2:58)' })
    ).toHaveAccessibleDescription(/structure fuel, corp hangars/i);
  });

  it('plays a picked video in a dialog and unloads it on close', async () => {
    const user = userEvent.setup();
    const { container } = render(<VideosPanel />);
    await user.click(screen.getByRole('button', { name: 'Play Moon mining (4:40)' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.querySelector('iframe')).toHaveAttribute(
      'src',
      videoEmbedUrl(TOUR_VIDEOS.moons.youtubeId)
    );
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(container.querySelector('iframe')).toBeNull();
  });
});
