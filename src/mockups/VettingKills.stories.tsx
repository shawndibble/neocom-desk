import type { Meta, StoryObj } from '@storybook/react-vite';
import { CorpVetting } from '@/routes/CorpVetting';
import {
  seedVettingCorporation,
  VETTING_SHELL_SCOPES,
  vettingShellRoutes,
} from '@/storybook/vettingShell';
import { VETTING_FIXTURE_REVIEWS } from '@/storybook/vettingFixture';
import { withSampleVetting } from '@/storybook/withSampleVetting';
import { ProposedReport } from './vettingRawDataParts';
import { KillConsentTerms, KillHistoryPage, KillHistoryPanel } from './vettingKillsParts';

const meta = {
  title: 'mockups/VettingKills',
  tags: ['!manifest'],
  decorators: [withSampleVetting],
  parameters: {
    layout: 'fullscreen',
    vetting: {},
    shell: {
      path: '/corp/vetting/open',
      routes: vettingShellRoutes(['Director']),
      scopes: VETTING_SHELL_SCOPES,
      seed: seedVettingCorporation,
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const PHONE = { globals: { viewport: { value: 'mobile1', isRotated: false } } } as const;

export const ReportToday: Story = {
  render: () => <CorpVetting />,
  parameters: {
    shell: {
      path: `/corp/vetting/open/${VETTING_FIXTURE_REVIEWS.flagged}`,
      routes: vettingShellRoutes(['Director']),
      scopes: VETTING_SHELL_SCOPES,
      seed: seedVettingCorporation,
    },
  },
};
export const ReportTodayPhone: Story = { ...ReportToday, ...PHONE };

export const Report: Story = {
  render: () => (
    <ProposedReport>
      <KillHistoryPanel />
    </ProposedReport>
  ),
};
export const ReportPhone: Story = { ...Report, ...PHONE };

export const ReportClean: Story = {
  render: () => (
    <ProposedReport>
      <KillHistoryPanel state="clean" />
    </ProposedReport>
  ),
};

export const ReportUnreachable: Story = {
  render: () => (
    <ProposedReport>
      <KillHistoryPanel state="unreachable" />
    </ProposedReport>
  ),
};
export const ReportUnreachablePhone: Story = { ...ReportUnreachable, ...PHONE };

export const KillHistory: Story = { render: () => <KillHistoryPage /> };
export const KillHistoryPhone: Story = { ...KillHistory, ...PHONE };

export const KillHistoryFlagged: Story = { render: () => <KillHistoryPage scope="flagged" /> };
export const KillHistoryFlaggedPhone: Story = { ...KillHistoryFlagged, ...PHONE };

export const Consent: Story = {
  render: () => (
    <div className="mx-auto max-w-2xl p-4">
      <KillConsentTerms />
    </div>
  ),
};
export const ConsentPhone: Story = { ...Consent, ...PHONE };
