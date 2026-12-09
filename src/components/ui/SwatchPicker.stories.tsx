import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { SwatchPicker } from './SwatchPicker';
import type { Swatch } from './swatches';

/** @summary Pick one of eight fixed hues (the Clock kinds set) or none, for a nav entry or a system note. */
const meta = {
  title: 'ui/SwatchPicker',
  component: SwatchPicker,
  tags: ['autodocs'],
  parameters: { layout: 'centered' },
} satisfies Meta<typeof SwatchPicker>;

export default meta;
type Story = StoryObj<typeof meta>;

function Controlled({ initial }: { initial: Swatch | null }) {
  const [value, setValue] = useState<Swatch | null>(initial);
  return <SwatchPicker label="Color" value={value} onChange={setValue} />;
}

/** @summary No color chosen: the neutral default. */
export const Unset: Story = {
  args: { label: 'Color', value: null, onChange: () => {} },
  render: () => <Controlled initial={null} />,
};

/** @summary A swatch chosen, ringed. */
export const Chosen: Story = {
  args: { label: 'Color', value: 'teal', onChange: () => {} },
  render: () => <Controlled initial="teal" />,
};
