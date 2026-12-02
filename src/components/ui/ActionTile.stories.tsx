import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ActionTile } from './ActionTile';
import * as Icon from './icons';

/** @summary A square action with an icon over a short visible label, four to a row. */
const meta = {
  title: 'ui/ActionTile',
  component: ActionTile,
  tags: ['autodocs'],
  parameters: { layout: 'centered' },
  args: { onClick: () => {} },
} satisfies Meta<typeof ActionTile>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @summary The one primary tile of a row. */
export const Primary: Story = {
  args: {
    tone: 'primary',
    icon: <Icon.AddToPlan />,
    label: 'Add stop',
    name: 'Add Jita as a stop',
  },
};

/** @summary The other tiles of a row. */
export const Neutral: Story = {
  args: { icon: <Icon.Milestone />, label: 'Set start', name: 'Start your trip in Jita' },
};

/** @summary Unavailable here: still focusable, says why through its name. */
export const Disabled: Story = {
  args: { ...Primary.args, disabled: true },
};

/** @summary A toggle: pressed, it reads Avoided and turns `danger`-tinted. */
export const Toggle: Story = {
  args: { icon: <Icon.Blocked />, label: 'Avoid', name: 'Avoid Jita' },
  render: function Render(args) {
    const [on, setOn] = useState(false);
    return (
      <ActionTile
        {...args}
        tone={on ? 'danger' : 'neutral'}
        label={on ? 'Avoided' : 'Avoid'}
        pressed={on}
        onClick={() => setOn(!on)}
      />
    );
  },
};

/** @summary Four to a row, as in the Star Map's system panel. */
export const Row: Story = {
  args: Primary.args,
  render: (args) => (
    <div className="grid w-80 grid-cols-4 gap-2">
      <ActionTile {...args} />
      <ActionTile
        icon={<Icon.Milestone />}
        label="Set start"
        name="Start your trip in Jita"
        onClick={args.onClick}
      />
      <ActionTile
        icon={<Icon.Location />}
        label="Waypoint"
        name="Set waypoint in game: Jita"
        onClick={args.onClick}
      />
      <ActionTile
        icon={<Icon.Blocked />}
        label="Avoid"
        name="Avoid Jita"
        pressed={false}
        onClick={args.onClick}
      />
    </div>
  ),
};
