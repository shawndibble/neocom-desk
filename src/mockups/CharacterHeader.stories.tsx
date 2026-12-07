import type { Meta, StoryObj } from '@storybook/react-vite';
import { db } from '@/db';
import { SAMPLE_CHARACTERS } from '@/storybook/sampleData';
import { NewComponent } from './NewComponent';
import {
  AlertsBell,
  DataAge,
  Frame,
  Lines,
  MoreMenu,
  NextBar,
  ProposedIdentity,
  RefreshButton,
  ScopeControl,
  TabRow,
} from './characterHeaderParts';

const meta = {
  title: 'mockups/CharacterHeader',
  tags: ['!manifest'],
  parameters: { layout: 'fullscreen', shell: { path: '/overview' } },
  loaders: [
    async () => {
      await db.characters.clear();
      await db.characters.bulkPut(
        SAMPLE_CHARACTERS.map((c, index) => ({
          characterId: c.characterId,
          name: c.name,
          ownerHash: `mock-${index}`,
          addedAt: index,
          corporationId: c.corporationId,
        }))
      );
      return {};
    },
  ],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const PHONE = { viewport: { value: 'phone390', isRotated: false } } as const;

const overviewCluster = (
  <>
    <MoreMenu items={['Customize', 'Refresh all']} />
    <AlertsBell showWhenEmpty />
  </>
);

function OverviewA() {
  return (
    <Frame note="Overview, variant A: Next and scope share one row under the tabs.">
      <NewComponent name="SharedCharacterHeader">
        <ProposedIdentity cluster={overviewCluster} />
      </NewComponent>
      <TabRow active="Overview" trailing={<DataAge />} />
      <NewComponent name="OverviewSecondRow">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <NextBar />
          </div>
          <ScopeControl />
        </div>
      </NewComponent>
      <Lines rows={4} />
    </Frame>
  );
}

function OverviewB() {
  return (
    <Frame note="Overview, variant B: scope at the end of the tab row, Next alone under it.">
      <NewComponent name="SharedCharacterHeader">
        <ProposedIdentity cluster={overviewCluster} />
      </NewComponent>
      <TabRow active="Overview" scope={<ScopeControl />} />
      <NextBar />
      <Lines rows={4} />
    </Frame>
  );
}

function Clones() {
  return (
    <Frame note="Clones: same header; phone cluster is ⋮ (Refresh) and bell, desktop keeps Refresh beside it.">
      <ProposedIdentity
        cluster={
          <>
            <span className="max-md:hidden">
              <RefreshButton />
            </span>
            <span className="md:hidden">
              <MoreMenu items={['Refresh']} />
            </span>
            <AlertsBell showWhenEmpty />
          </>
        }
      />
      <TabRow active="Clones" trailing={<DataAge />} />
      <Lines rows={4} />
    </Frame>
  );
}

function Employment() {
  return (
    <Frame note="Employment History: phone cluster is always ⋮ and bell (Refresh and Export live in the ⋮); desktop keeps Refresh beside it.">
      <ProposedIdentity
        cluster={
          <>
            <span className="max-md:hidden">
              <RefreshButton />
            </span>
            <MoreMenu items={['Export CSV', 'Refresh']} />
            <AlertsBell showWhenEmpty />
          </>
        }
      />
      <TabRow active="Employment History" trailing={<DataAge />} />
      <Lines rows={4} />
    </Frame>
  );
}

export const OverviewAProposed: Story = { render: () => <OverviewA /> };
export const OverviewAPhone: Story = { render: () => <OverviewA />, globals: PHONE };
export const OverviewBProposed: Story = { render: () => <OverviewB /> };
export const OverviewBPhone: Story = { render: () => <OverviewB />, globals: PHONE };
export const ClonesProposed: Story = { render: () => <Clones /> };
export const ClonesPhone: Story = { render: () => <Clones />, globals: PHONE };
export const EmploymentProposed: Story = { render: () => <Employment /> };
export const EmploymentPhone: Story = { render: () => <Employment />, globals: PHONE };
