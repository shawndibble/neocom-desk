import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { PageHeader } from '@/components/ui';
import { PageHeaderSlotProvider } from '@/components/ui/PageHeaderSlotProvider';
import { TOUR_VIDEOS, videoEmbedUrl } from './videoCatalog';
import { PageVideoHost } from './PageVideoHost';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <PageHeaderSlotProvider>
        <PageVideoHost />
        <PageHeader title="Page" />
      </PageHeaderSlotProvider>
    </MemoryRouter>
  );
}

describe('PageVideoHost', () => {
  it('puts a play button after the title that starts at the page chapter', async () => {
    const user = userEvent.setup();
    renderAt('/assets/move');
    const header = within(screen.getByRole('banner'));
    await user.click(header.getByRole('button', { name: "Watch this page's video" }));
    expect(screen.getByRole('dialog').querySelector('iframe')).toHaveAttribute(
      'src',
      videoEmbedUrl(TOUR_VIDEOS.moving.youtubeId, 85)
    );
  });

  it('adds nothing to a page without a video', () => {
    renderAt('/market');
    expect(screen.queryByRole('button', { name: "Watch this page's video" })).toBeNull();
  });
});
