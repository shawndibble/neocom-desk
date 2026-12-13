import type { Meta, StoryObj } from '@storybook/react-vite';
import { db } from '@/db';
import { FleetOpPublicPage } from './fleetOpsPublicParts';

const summary = (story: string) => ({ docs: { description: { story: `@summary ${story}` } } });

const meta = {
  title: 'mockups/FleetOpsPublic',
  tags: ['!manifest'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const phone = { globals: { viewport: { value: 'mobile1', isRotated: false } } } as const;

export const SignedOut: Story = {
  loaders: [() => db.characters.clear()],
  render: () => <FleetOpPublicPage signedIn={false} />,
  parameters: summary('Public link, outside the app shell, signed out.'),
};

export const SignedOutPhone: Story = { ...SignedOut, ...phone };

export const SignedIn: Story = {
  loaders: [
    () =>
      db.characters.put({
        characterId: 2112000001,
        name: 'Aria Voss',
        ownerHash: 'sample-viewer',
        addedAt: 0,
      }),
  ],
  render: () => <FleetOpPublicPage signedIn />,
  parameters: summary('Public link, signed in.'),
};

export const SignedInPhone: Story = { ...SignedIn, ...phone };
