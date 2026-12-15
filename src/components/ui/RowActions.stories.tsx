import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  MenuCheckboxItem,
  MenuHint,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  RowActionsMenu,
  RowMoreActions,
} from './RowActions';

/** @summary One item list drawn two ways (docs/DESIGN.md §6c): right-click or touch-and-hold on the row, and the visible ⋮ button. */
const meta = {
  title: 'ui/RowActionsMenu',
  component: RowActionsMenu,
  tags: ['autodocs'],
  parameters: { layout: 'centered' },
} satisfies Meta<typeof RowActionsMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @summary A card with the ⋮ at its header's edge; right-click anywhere on it opens the same items. */
export const CardMenu: Story = {
  args: {
    name: 'Wallet',
    items: (
      <>
        <MenuItem>Open Wallet page</MenuItem>
        <MenuSeparator />
        <MenuLabel>Range</MenuLabel>
        <MenuRadioGroup value="30">
          <MenuRadioItem value="7">7 days</MenuRadioItem>
          <MenuRadioItem value="30">30 days</MenuRadioItem>
        </MenuRadioGroup>
        <MenuSeparator />
        <MenuCheckboxItem checked>Show title</MenuCheckboxItem>
      </>
    ),
    children: (
      <section className="w-72 rounded-xs border border-line bg-panel">
        <div className="flex items-center border-b border-line px-2.5 py-1 text-xs font-semibold uppercase">
          Wallet
          <span className="flex-1" />
          <RowMoreActions label="Settings for Wallet" />
        </div>
        <p className="p-3 text-text-dim">Right-click or touch and hold anywhere on the card.</p>
      </section>
    ),
  },
};

/** @summary A row whose click goes to another page: `openHref` leads both menus with "Open in new tab". */
export const OpenInNewTab: Story = {
  args: {
    name: 'Tritanium',
    openHref: '/market/browser?type=34',
    items: (
      <>
        <MenuItem>Copy name</MenuItem>
        <MenuItem>Show info</MenuItem>
      </>
    ),
    children: (
      <div className="flex w-72 items-center rounded-xs border border-line bg-panel px-2.5 py-1">
        Tritanium
        <span className="flex-1" />
        <RowMoreActions />
      </div>
    ),
  },
};

/** @summary An item whose use needs a sentence takes a `MenuHint` under it, named by `aria-describedby`. */
export const WithHint: Story = {
  args: {
    name: 'Jita IV',
    items: (
      <>
        <MenuItem aria-describedby="story-template-hint">Copy template</MenuItem>
        <MenuHint id="story-template-hint">
          In game: Templates → Import &amp; Export, then load from the clipboard.
        </MenuHint>
      </>
    ),
    children: (
      <div className="flex w-72 items-center rounded-xs border border-line bg-panel px-2.5 py-1">
        Jita IV
        <span className="flex-1" />
        <RowMoreActions />
      </div>
    ),
  },
};
