import type { Meta, StoryObj } from '@storybook/react-vite';
import { Modal, Popover, PopoverContent, PopoverTrigger, Button } from '@/components/ui';
import type { EffectiveStanding } from '@/features/character/contactStandings';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { PublicCheckView } from './PublicCheckCard';
import type { PublicChecks } from './publicChecks';

const NOW = Date.now();

const flagged: PublicChecks = {
  corporationId: 98000003,
  corporationName: 'Blood Moon Syndicate',
  inCorpMs: 3 * DAY_MS,
  recentCorps: 4,
  kills: 23,
  losses: 6,
  killedOurs: [
    {
      killmailId: 128840211,
      at: NOW - 9 * HOUR_MS,
      value: 84_300_000,
      victimId: 2117000001,
      victimName: 'Tobin Hale',
    },
    {
      killmailId: 128512007,
      at: NOW - 41 * DAY_MS,
      value: 312_500_000,
      victimId: 2117000002,
      victimName: 'Mara Kestrel',
    },
  ],
  watchlisted: ['Blood Moon Syndicate'],
  standing: {
    standing: -5,
    band: 'orange',
    source: 'character',
    sourceId: 2112625428,
    owner: 'corporation',
    contact: { contact_id: 2112625428, contact_type: 'character', standing: -5 },
  } satisfies EffectiveStanding,
};

const clear: PublicChecks = {
  corporationId: 98000004,
  corporationName: 'Quiet Haulers',
  inCorpMs: 410 * DAY_MS,
  recentCorps: 0,
  kills: 4,
  losses: 1,
  killedOurs: [],
  watchlisted: [],
  standing: null,
};

const meta = {
  title: 'fleets/PublicCheckView',
  component: PublicCheckView,
  args: { pilotId: 2112625428, name: 'Vex Arrandor', checks: flagged, canVet: true },
  render: (args) => (
    <Modal open onClose={() => undefined} title={`Public checks for ${args.name}`}>
      <PublicCheckView {...args} />
    </Modal>
  ),
} satisfies Meta<typeof PublicCheckView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Flagged: Story = {};

export const Clear: Story = { args: { name: 'Ilse Varro', checks: clear, canVet: false } };

export const InWaitlistPopover: Story = {
  render: (args) => (
    <div className="flex justify-end p-4">
      <Popover open>
        <PopoverTrigger asChild>
          <Button size="sm">Public checks</Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          collisionPadding={8}
          aria-label="Public checks"
          className="max-h-[var(--radix-popover-content-available-height)] w-80 max-w-[calc(100vw-1rem)] p-3"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus();
          }}
        >
          <PublicCheckView {...args} />
        </PopoverContent>
      </Popover>
    </div>
  ),
};
