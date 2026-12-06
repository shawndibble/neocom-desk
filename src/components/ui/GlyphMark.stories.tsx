import type { Meta, StoryObj } from '@storybook/react-vite';
import { GlyphMark } from './GlyphMark';
import { Dock } from './icons';

/** @summary Small icon-only mark on a row; its tooltip explains it, slashed when it says "none". */
const meta = {
  title: 'ui/GlyphMark',
  component: GlyphMark,
  tags: ['autodocs'],
  args: { icon: Dock, label: 'Dock: Jita IV - Moon 4 - Caldari Navy Assembly Plant' },
} satisfies Meta<typeof GlyphMark>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @summary On: the glyph in the row's dim tone. */
export const On: Story = { args: { className: 'text-text-dim' } };

/** @summary Off: faint and slashed (a jump landing with no dock). */
export const Off: Story = {
  args: { off: true, className: 'text-text-faint', label: 'No known dock here' },
};
