import type { Meta, StoryObj } from '@storybook/react-vite';
import { SignInCard } from './SignInCard';

const meta = {
  title: 'ui/SignInCard',
  component: SignInCard,
  tags: ['autodocs'],
  args: { onSignIn: () => {} },
} satisfies Meta<typeof SignInCard>;

export default meta;
type Story = StoryObj<typeof meta>;

/** @summary One line on what signing in adds here, and the EVE SSO button. */
export const Default: Story = {
  args: { children: 'Sign in to see which of these ships you can fly.' },
};

/** @summary While the login redirect starts. */
export const Pending: Story = {
  args: { children: 'Sign in to see your open orders here.', pending: true },
};
