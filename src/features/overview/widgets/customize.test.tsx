import { useMemo, useState } from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { createFeedStore } from './data/feedStore';
import { FeedStoreContext } from './data/feedStoreContext';
import { CustomizeBar } from './CustomizeBar';
import { useOverviewEdit } from './editContext';
import { Gallery } from './Gallery';
import { MAX_WIDGETS, type OverviewLayout, type Widget } from './layout';
import { OverviewEditProvider } from './OverviewEditProvider';
import { PhoneCustomizeList } from './PhoneCustomizeList';
import { RoleChooser } from './RoleChooser';
import { WidgetGrid } from './WidgetGrid';

const w = (id: string, kind: string, extra: Partial<Widget> = {}): Widget => ({
  id,
  kind,
  size: 'S',
  view: 'number',
  scope: 'header',
  showOnPhone: true,
  ...extra,
});

const START: OverviewLayout = {
  version: 1,
  widgets: [w('a', 'wallet'), w('b', 'training'), w('c', 'mail')],
};

const ids = (layout: OverviewLayout) => layout.widgets.map((x) => x.id);

function Shell({ phone = false }: { phone?: boolean }) {
  const edit = useOverviewEdit();
  const [gallery, setGallery] = useState(false);
  return (
    <>
      <button type="button" onClick={edit.startEditing}>
        Start customizing
      </button>
      {edit.editing && <CustomizeBar onAdd={() => setGallery(true)} onRoles={() => undefined} />}
      {phone ? (
        <PhoneCustomizeList />
      ) : (
        <WidgetGrid
          widgets={edit.layout.widgets}
          editing={edit.editing}
          onAdd={() => setGallery(true)}
        />
      )}
      <Gallery open={gallery} onClose={() => setGallery(false)} />
    </>
  );
}

function Host({
  initial = START,
  phone = false,
  onSeen,
}: {
  initial?: OverviewLayout;
  phone?: boolean;
  onSeen?: (layout: OverviewLayout) => void;
}) {
  const [layout, setLayout] = useState(initial);
  const store = useMemo(() => createFeedStore(), []);
  return (
    <MemoryRouter>
      <FeedStoreContext.Provider value={store}>
        <OverviewEditProvider
          layout={layout}
          onLayoutChange={(next) => {
            setLayout(next);
            onSeen?.(next);
          }}
        >
          <Shell phone={phone} />
        </OverviewEditProvider>
      </FeedStoreContext.Provider>
    </MemoryRouter>
  );
}

function setup(props: Parameters<typeof Host>[0] = {}) {
  const seen = { current: props.initial ?? START };
  const user = userEvent.setup();
  render(
    <Host
      {...props}
      onSeen={(next) => {
        seen.current = next;
      }}
    />
  );
  return { user, seen };
}

const order = () =>
  screen
    .getAllByRole('region')
    .map((r) => r.getAttribute('aria-label'))
    .filter((name) => ['Wallet', 'Training', 'Mail'].includes(name ?? ''));

describe('Customize', () => {
  it('shows the edit bar with the widget count, and Done keeps the changes', async () => {
    const { user, seen } = setup();
    await user.click(screen.getByRole('button', { name: 'Start customizing' }));
    const bar = screen.getByRole('region', { name: 'Customize the Overview' });
    expect(within(bar).getByText('Customizing')).toBeInTheDocument();
    expect(within(bar).getByText(`3 of ${MAX_WIDGETS} widgets`)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Move Mail earlier' }));
    expect(ids(seen.current)).toEqual(['a', 'c', 'b']);
    await user.click(within(bar).getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('region', { name: 'Customize the Overview' })).toBeNull();
    expect(ids(seen.current)).toEqual(['a', 'c', 'b']);
  });

  it('Cancel puts back exactly the layout Customize began with', async () => {
    const { user, seen } = setup();
    await user.click(screen.getByRole('button', { name: 'Start customizing' }));
    await user.click(screen.getByRole('button', { name: 'Move Mail earlier' }));
    await user.click(screen.getByRole('button', { name: 'Remove Wallet' }));
    const sizeGroup = screen.getByRole('group', { name: 'Size of Mail' });
    await user.click(within(sizeGroup).getByRole('button', { name: 'Full' }));
    expect(seen.current).not.toEqual(START);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(seen.current).toEqual(START);
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('resizing raises an Undo toast that puts the size back', async () => {
    const { user, seen } = setup();
    await user.click(screen.getByRole('button', { name: 'Start customizing' }));
    const sizeGroup = screen.getByRole('group', { name: 'Size of Wallet' });
    await user.click(within(sizeGroup).getByRole('button', { name: 'L' }));
    expect(seen.current.widgets[0].size).toBe('L');
    expect(screen.getAllByText('Widget resized').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(seen.current.widgets[0].size).toBe('S');
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('removing hands focus to the next widget instead of dropping it', async () => {
    const { user, seen } = setup();
    await user.click(screen.getByRole('button', { name: 'Start customizing' }));
    await user.click(screen.getByRole('button', { name: 'Remove Training' }));
    expect(ids(seen.current)).toEqual(['a', 'c']);
    expect(screen.getByRole('button', { name: 'Settings for Mail' })).toHaveFocus();
  });

  it('disables Move earlier on the first widget and Move later on the last', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Start customizing' }));
    expect(screen.getByRole('button', { name: 'Move Wallet earlier' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Mail later' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Wallet later' })).toBeEnabled();
  });

  it('gives each widget a drag handle while customizing', async () => {
    const { user } = setup();
    expect(screen.queryByRole('button', { name: 'Move Wallet' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Start customizing' }));
    expect(screen.getByRole('button', { name: 'Move Wallet' })).toBeInTheDocument();
  });

  it('asks before Reset; Keep leaves the layout, Reset replaces it and can be undone', async () => {
    const { user, seen } = setup();
    await user.click(screen.getByRole('button', { name: 'Start customizing' }));
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByText('Reset the layout?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Keep' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Keep' }));
    expect(seen.current).toEqual(START);
    expect(screen.getByRole('button', { name: 'Reset' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(seen.current.widgets.length).toBeGreaterThan(3);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(seen.current).toEqual(START);
  });

  it('puts focus on Add widget after a confirmed Reset', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Start customizing' }));
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByRole('button', { name: 'Add widget' })).toHaveFocus();
  });

  it('Done drops the Undo toast raised inside Customize', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Start customizing' }));
    await user.click(screen.getByRole('button', { name: 'Remove Wallet' }));
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('Done keeps an Undo toast raised from the settings menu outside Customize', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Settings for Training' }));
    await user.click(screen.getByRole('menuitem', { name: 'Remove from Overview' }));
    await user.click(screen.getByRole('button', { name: 'Start customizing' }));
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();
  });

  it('reorders and removes on a phone with its own list', async () => {
    const { user, seen } = setup({ phone: true });
    await user.click(screen.getByRole('button', { name: 'Start customizing' }));
    expect(screen.getByText(/set on a larger screen/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Move Wallet down' }));
    expect(ids(seen.current)).toEqual(['b', 'a', 'c']);
    await user.click(screen.getByRole('button', { name: 'Remove Mail' }));
    expect(ids(seen.current)).toEqual(['b', 'a']);
  });
});

describe('Widget menu', () => {
  it('switches the view among only the views the kind has', async () => {
    const { user, seen } = setup();
    await user.click(screen.getByRole('button', { name: 'Settings for Wallet' }));
    expect(screen.getByRole('menuitemradio', { name: 'Chart' })).toBeInTheDocument();
    await user.click(screen.getByRole('menuitemradio', { name: 'Table' }));
    expect(seen.current.widgets[0].view).toBe('table');

    await user.click(screen.getByRole('button', { name: 'Settings for Mail' }));
    expect(screen.queryByRole('menuitemradio', { name: 'Chart' })).toBeNull();
    await user.keyboard('{Escape}');
  });

  it('offers Range only to kinds with a time window', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Settings for Wallet' }));
    expect(screen.getByRole('menuitemradio', { name: '90d' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Settings for Mail' }));
    expect(screen.queryByRole('menuitemradio', { name: '90d' })).toBeNull();
  });

  it('offers the Calendar a Range of 7d, 30d or All, on 7d for a widget stored without one', async () => {
    const board: OverviewLayout = {
      version: 1,
      widgets: [w('c', 'comingUp', { view: 'chart', size: 'L' })],
    };
    const { user, seen } = setup({ initial: board });
    await user.click(screen.getByRole('button', { name: /^Settings for / }));
    expect(screen.getByRole('menuitemradio', { name: '7d' })).toBeChecked();
    expect(screen.getByRole('menuitemradio', { name: '30d' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitemradio', { name: '90d' })).toBeNull();
    await user.click(screen.getByRole('menuitemradio', { name: 'All' }));
    expect(seen.current.widgets[0].range).toBe('all');
  });

  it('offers the Calendar its Range only on the Chart view, the only view it cuts', async () => {
    const board: OverviewLayout = {
      version: 1,
      widgets: [w('c', 'comingUp', { view: 'table', size: 'L' })],
    };
    const { user } = setup({ initial: board });
    await user.click(screen.getByRole('button', { name: /^Settings for / }));
    expect(screen.queryByRole('menuitemradio', { name: '7d' })).toBeNull();
    await user.click(screen.getByRole('menuitemradio', { name: 'Chart' }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: /^Settings for / }));
    expect(screen.getByRole('menuitemradio', { name: '7d' })).toBeChecked();
  });

  it('offers Show to Structures and stores Problems only', async () => {
    const fleet: OverviewLayout = {
      version: 1,
      widgets: [w('s', 'structures', { view: 'table' })],
    };
    const { user, seen } = setup({ initial: fleet });
    await user.click(screen.getByRole('button', { name: 'Settings for Structures' }));
    expect(screen.getByRole('menuitemradio', { name: 'All structures' })).toBeChecked();
    await user.click(screen.getByRole('menuitemradio', { name: 'Problems only' }));
    expect(seen.current.widgets[0].show).toBe('problems');
  });

  it('offers Source to Profit, with All characters on every Source', async () => {
    const profit: OverviewLayout = {
      version: 1,
      widgets: [w('p', 'profit', { view: 'chart', profitSource: 'both' })],
    };
    const { user, seen } = setup({ initial: profit });
    await user.click(screen.getByRole('button', { name: 'Settings for Profit' }));
    expect(screen.getByRole('menuitemradio', { name: 'Both' })).toBeChecked();
    expect(screen.getByRole('menuitemradio', { name: 'All characters' })).not.toHaveAttribute(
      'aria-disabled',
      'true'
    );
    await user.click(screen.getByRole('menuitemradio', { name: 'Trading' }));
    expect(seen.current.widgets[0].profitSource).toBe('trading');

    await user.click(screen.getByRole('button', { name: 'Settings for Profit' }));
    expect(screen.getByRole('menuitemradio', { name: 'All characters' })).not.toHaveAttribute(
      'aria-disabled',
      'true'
    );
    await user.keyboard('{Escape}');
  });

  it('offers Where to Skyhook raids, and the jumps radius only under Near me', async () => {
    const raids: OverviewLayout = { version: 1, widgets: [w('r', 'sovRaids', { view: 'table' })] };
    const { user, seen } = setup({ initial: raids });
    await user.click(screen.getByRole('button', { name: 'Settings for Skyhook raids' }));
    expect(screen.getByRole('menuitemradio', { name: 'My alliance' })).toBeChecked();
    expect(screen.queryByRole('menuitemradio', { name: '15 jumps' })).toBeNull();
    await user.click(screen.getByRole('menuitemradio', { name: 'Near me' }));
    expect(seen.current.widgets[0].raidsWhere).toBe('near');

    await user.click(screen.getByRole('button', { name: 'Settings for Skyhook raids' }));
    expect(screen.getByRole('menuitemradio', { name: '8 jumps' })).toBeChecked();
    await user.click(screen.getByRole('menuitemradio', { name: '15 jumps' }));
    expect(seen.current.widgets[0].raidsRadius).toBe(15);
  });

  it('switches the Wallet to Flow, keeping its view and range, and names it after the Show', async () => {
    const wallet: OverviewLayout = {
      version: 1,
      widgets: [w('a', 'wallet', { view: 'table', range: 90 })],
    };
    const { user, seen } = setup({ initial: wallet });
    await user.click(screen.getByRole('button', { name: 'Settings for Wallet' }));
    expect(screen.getByRole('menuitemradio', { name: 'Balance' })).toBeChecked();
    await user.click(screen.getByRole('menuitemradio', { name: 'Flow' }));
    expect(seen.current.widgets[0]).toMatchObject({ show: 'flow', view: 'table', range: 90 });

    await user.click(screen.getByRole('button', { name: 'Settings for Wallet flow' }));
    expect(screen.getByRole('menuitemradio', { name: 'Flow' })).toBeChecked();
    await user.click(screen.getByRole('menuitemradio', { name: 'Balance' }));
    expect('show' in seen.current.widgets[0]).toBe(false);
  });

  it('gives a kind with no Show setting no Show group', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Settings for Mail' }));
    expect(screen.queryByRole('menuitemradio', { name: 'Flow' })).toBeNull();
  });

  it('gives a kind with no Where setting no Where group', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Settings for Mail' }));
    expect(screen.queryByRole('menuitemradio', { name: 'Near me' })).toBeNull();
  });

  it('disables All characters for a kind that reads the header Character only, with the reason', async () => {
    const { user } = setup({ initial: { version: 1, widgets: [w('a', 'sp')] } });
    await user.click(screen.getByRole('button', { name: 'Settings for Skill points' }));
    expect(screen.getByRole('menuitemradio', { name: 'All characters' })).toHaveAttribute(
      'aria-disabled',
      'true'
    );
    expect(screen.getByText('This widget shows the header Character only.')).toBeInTheDocument();
  });

  it('duplicates, moves to the bottom and toggles Show on phone', async () => {
    const { user, seen } = setup();
    await user.click(screen.getByRole('button', { name: 'Settings for Wallet' }));
    await user.click(screen.getByRole('menuitem', { name: 'Duplicate' }));
    expect(seen.current.widgets).toHaveLength(4);
    expect(seen.current.widgets[1].kind).toBe('wallet');
    expect(screen.getAllByText('Widget duplicated').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Settings for Training' }));
    await user.click(screen.getByRole('menuitem', { name: 'Move to bottom' }));
    expect(seen.current.widgets.at(-1)?.id).toBe('b');

    await user.click(screen.getByRole('button', { name: 'Settings for Mail' }));
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Show on phone' }));
    expect(seen.current.widgets.find((x) => x.id === 'c')?.showOnPhone).toBe(false);
  });

  it('disables Duplicate at the 30 widget limit', async () => {
    const full: OverviewLayout = {
      version: 1,
      widgets: Array.from({ length: MAX_WIDGETS }, (_, i) => w(`x${i}`, 'mail')),
    };
    const { user } = setup({ initial: full });
    await user.click(screen.getAllByRole('button', { name: 'Settings for Mail' })[0]);
    expect(screen.getByRole('menuitem', { name: 'Duplicate' })).toHaveAttribute(
      'aria-disabled',
      'true'
    );
  });

  it('renames through a dialog and clears the name when emptied', async () => {
    const { user, seen } = setup();
    await user.click(screen.getByRole('button', { name: 'Settings for Wallet' }));
    await user.click(screen.getByRole('menuitem', { name: 'Rename' }));
    const field = await screen.findByRole('textbox', { name: 'Name' });
    await user.type(field, 'Main purse');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(seen.current.widgets[0].title).toBe('Main purse');
    expect(screen.getByRole('region', { name: 'Main purse' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Settings for Main purse' }));
    await user.click(screen.getByRole('menuitem', { name: 'Rename' }));
    const again = await screen.findByRole('textbox', { name: 'Name' });
    await user.clear(again);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(seen.current.widgets[0].title).toBeUndefined();
  });

  it('removes from the Overview with an Undo', async () => {
    const { user, seen } = setup();
    await user.click(screen.getByRole('button', { name: 'Settings for Training' }));
    await user.click(screen.getByRole('menuitem', { name: 'Remove from Overview' }));
    expect(ids(seen.current)).toEqual(['a', 'c']);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(seen.current).toEqual(START);
    expect(order()).toEqual(['Wallet', 'Training', 'Mail']);
  });
});

describe('RoleChooser', () => {
  it('builds the layout from the chosen roles, with the base four always in', async () => {
    const user = userEvent.setup();
    let built: OverviewLayout | null = null;
    render(<RoleChooser firstRun onChoose={(l) => (built = l)} />);
    expect(screen.getByRole('heading', { name: 'What do you do in EVE?' })).toBeInTheDocument();
    expect(
      screen.getByText('Always included: Wallet, Training, Calendar and Mail.')
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Planetary industry' }));
    await user.click(screen.getByRole('button', { name: 'Build my Overview' }));
    const kinds = (built as OverviewLayout | null)?.widgets.map((x) => x.kind);
    expect(kinds).toEqual(['wallet', 'training', 'comingUp', 'mail', 'planetary']);
  });

  it('leaves out corp widgets while the corp roles are not known', async () => {
    const user = userEvent.setup();
    let built: OverviewLayout | null = null;
    render(<RoleChooser firstRun onChoose={(l) => (built = l)} />);
    await user.click(screen.getByRole('button', { name: 'Miner' }));
    await user.click(screen.getByRole('button', { name: 'Industrialist' }));
    await user.click(screen.getByRole('button', { name: 'Build my Overview' }));
    const kinds = (built as OverviewLayout | null)?.widgets.map((x) => x.kind);
    expect(kinds).toContain('miningYield');
    expect(kinds).not.toContain('moonChunks');
    expect(kinds).not.toContain('structures');
  });

  it('Just the basics is the base four', async () => {
    const user = userEvent.setup();
    let built: OverviewLayout | null = null;
    render(<RoleChooser firstRun onChoose={(l) => (built = l)} />);
    await user.click(screen.getByRole('button', { name: 'Just the basics' }));
    expect((built as OverviewLayout | null)?.widgets.map((x) => x.kind)).toEqual([
      'wallet',
      'training',
      'comingUp',
      'mail',
    ]);
  });

  it('offers Cancel instead of Just the basics when reached from Customize', async () => {
    const user = userEvent.setup();
    let cancelled = false;
    render(
      <RoleChooser
        firstRun={false}
        onChoose={() => undefined}
        onCancel={() => (cancelled = true)}
      />
    );
    expect(screen.queryByRole('button', { name: 'Just the basics' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(cancelled).toBe(true);
  });
});
