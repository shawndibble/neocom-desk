import type { Meta, StoryObj } from '@storybook/react-vite';
import { FleetOpPublicPage } from './fleetOpsPublicParts';

const summary = (story: string) => ({ docs: { description: { story } } });

const meta = {
  title: 'mockups/FleetOpsPublic',
  tags: ['!manifest'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const phone = { globals: { viewport: { value: 'mobile1', isRotated: false } } } as const;

export const SignedOut: Story = {
  render: () => <FleetOpPublicPage signedIn={false} />,
  parameters: summary('Public link, outside the app shell, signed out.'),
};

export const SignedOutPhone: Story = { ...SignedOut, ...phone };

export const SignedIn: Story = {
  render: () => <FleetOpPublicPage signedIn />,
  parameters: summary('Public link, signed in.'),
};

export const SignedInPhone: Story = { ...SignedIn, ...phone };
