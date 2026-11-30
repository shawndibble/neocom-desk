import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { PageHeader } from '@/components/ui';
import { PageHeaderSlotProvider } from '@/components/ui/PageHeaderSlotProvider';
import { TIP_VIDEOS, TOUR_VIDEOS, videoEmbedUrl } from './videoCatalog';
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

  it('starts a quick tip at its beginning', async () => {
    const user = userEvent.setup();
    renderAt('/clones');
    await user.click(screen.getByRole('button', { name: "Watch this page's video" }));
    expect(screen.getByRole('dialog').querySelector('iframe')).toHaveAttribute(
      'src',
      videoEmbedUrl(TIP_VIDEOS.fastestClone.youtubeId)
    );
  });

  it('offers a small menu on a page with several videos, each opening at its chapter', async () => {
    const user = userEvent.setup();
    renderAt('/ships/fittings/edit');
    await user.click(screen.getByRole('button', { name: "Watch this page's videos" }));
    const menu = within(screen.getByRole('menu'));
    expect(menu.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Make it fit and Make flyable',
      'Improve a fit on your budget',
    ]);
    await user.click(menu.getByRole('menuitem', { name: 'Make it fit and Make flyable' }));
    expect(await screen.findByRole('dialog')).toContainElement(
      document.querySelector(`iframe[src="${videoEmbedUrl(TOUR_VIDEOS.undock.youtubeId, 32)}"]`)
    );
  });

  it('adds nothing to a page without a video', () => {
    renderAt('/market/orders');
    expect(screen.queryByRole('button', { name: "Watch this page's video" })).toBeNull();
  });
});
