import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { createFeedStore } from './data/feedStore';
import { FeedStoreContext } from './data/feedStoreContext';
import { OverviewRefreshContext } from './data/refreshContext';
import { WidgetDataProvider } from './data/WidgetDataProvider';
import { builderEpoch } from './data/models';
import { Widget } from './Widget';
import type { Widget as WidgetModel } from './layout';

vi.mock('@/app/grantAction', () => ({ beginGrant: vi.fn(async () => undefined) }));

const NOW = Date.now();

const kills: WidgetModel = {
  id: 'k',
  kind: 'kills',
  size: 'M',
  view: 'chart',
  range: 30,
  scope: 'all',
  showOnPhone: true,
};

const RAW_KEY = /\b(overview|widgetCharts|travel|market)\.[\w.]+/;

describe('an Overview widget whose builder loads after the shell', () => {
  it('shows Loading, never a raw key, then draws its chart once the builder arrives', async () => {
    const store = createFeedStore();
    store.set('kills', {
      data: {
        entries: [
          {
            characterId: 1,
            killmailId: 1,
            side: 'kill',
            timeMs: NOW - 3_600_000,
            systemId: 30000142,
            shipTypeId: 626,
            flownTypeId: 626,
            value: 5_000_000,
          },
        ],
        reach: { 1: null },
        failedIds: [],
        trackedIds: [1],
        systemNames: new Map([[30000142, 'Jita']]),
        typeNames: new Map([[626, 'Vexor']]),
        fetchedAt: new Date(NOW),
      },
      error: false,
      loading: false,
    });
    const before = builderEpoch();
    render(
      <MemoryRouter>
        <OverviewRefreshContext.Provider value={{ epoch: 0, refresh: vi.fn() }}>
          <WidgetDataProvider kinds={['kills']} widgets={[]}>
            <FeedStoreContext.Provider value={store}>
              <Widget widget={kills} />
            </FeedStoreContext.Provider>
          </WidgetDataProvider>
        </OverviewRefreshContext.Provider>
      </MemoryRouter>
    );
    const region = screen.getByRole('region', { name: 'Kills and losses' });
    expect(builderEpoch()).toBe(before);
    expect(within(region).getByText('Loading')).toBeInTheDocument();
    expect(region.textContent).not.toMatch(RAW_KEY);

    await waitFor(() => expect(within(region).getByText('max 1 per week')).toBeInTheDocument());
    expect(builderEpoch()).toBeGreaterThan(before);
    expect(within(region).getByText(/Kills and losses per week over 5 weeks/)).toBeInTheDocument();
    expect(within(region).queryByText('Loading')).not.toBeInTheDocument();
    expect(region.textContent).not.toMatch(RAW_KEY);
  });
});
