import { useMemo, useState } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { createFeedStore } from './data/feedStore';
import { FeedStoreContext } from './data/feedStoreContext';
import type { KindView } from './data/types';
import { useOverviewEdit } from './editContext';
import type { OverviewLayout } from './layout';
import { OverviewEditProvider } from './OverviewEditProvider';
import { Widget } from './Widget';
import { WidgetMenu } from './WidgetMenu';

const VIEW: KindView = {
  status: {
    hasStaleData: false,
    loading: false,
    needsPermission: false,
    error: false,
    hasData: true,
    isEmpty: false,
  },
  fetchedAt: null,
  fromCache: false,
  to: '/market/orders',
  number: { value: '2', tone: 'clear' },
  rows: [],
  deadlines: [],
  summary: '',
  table: {
    columns: ['item', 'price', 'qty', 'station', 'expires'].map((key) => ({
      key,
      label: key.toUpperCase(),
    })),
    rows: [{ key: 'r', cells: ['Tritanium', '5', '100', 'Jita', '3d'] }],
  },
};

function Card() {
  const edit = useOverviewEdit();
  const widget = edit.layout.widgets[0]!;
  return (
    <Widget
      widget={widget}
      previewView={VIEW}
      menu={(card, { to, table }) => (
        <WidgetMenu widget={widget} to={to} table={table}>
          {card}
        </WidgetMenu>
      )}
    />
  );
}

function setup(widget: Partial<OverviewLayout['widgets'][number]> = {}) {
  const seen: { current: OverviewLayout } = {
    current: {
      version: 1,
      widgets: [
        {
          id: 'a',
          kind: 'orders',
          size: 'M',
          view: 'table',
          scope: 'header',
          showOnPhone: true,
          ...widget,
        },
      ],
    },
  };
  function Host() {
    const [layout, setLayout] = useState(seen.current);
    const store = useMemo(() => createFeedStore(), []);
    return (
      <MemoryRouter>
        <FeedStoreContext.Provider value={store}>
          <OverviewEditProvider
            layout={layout}
            onLayoutChange={(next) => {
              seen.current = next;
              setLayout(next);
            }}
          >
            <Card />
          </OverviewEditProvider>
        </FeedStoreContext.Provider>
      </MemoryRouter>
    );
  }
  render(<Host />);
  return { user: userEvent.setup(), seen };
}

const headers = () => within(screen.getByRole('table')).getAllByRole('columnheader');

describe('the widget Columns menu', () => {
  it('ticks the columns the size shows, and a pick replaces them in the table', async () => {
    const { user, seen } = setup();
    expect(headers()).toHaveLength(4);
    await user.click(screen.getByRole('button', { name: /^Settings for/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Columns' }));
    const qty = screen.getByRole('menuitemcheckbox', { name: 'QTY' });
    expect(qty).toBeChecked();
    expect(screen.getByRole('menuitemcheckbox', { name: 'EXPIRES' })).not.toBeChecked();
    fireEvent.click(qty);
    expect(seen.current.widgets[0]!.columns).toEqual(['price', 'station']);
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'EXPIRES' }));
    expect(seen.current.widgets[0]!.columns).toEqual(['price', 'station', 'expires']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Default columns' }));
    expect(seen.current.widgets[0]).not.toHaveProperty('columns');
  });

  it('is not offered where the widget draws no table', async () => {
    const { user } = setup({ view: 'chart', size: 'S' });
    await user.click(screen.getByRole('button', { name: /^Settings for/ }));
    expect(screen.queryByRole('menuitem', { name: 'Columns' })).toBeNull();
  });
});
