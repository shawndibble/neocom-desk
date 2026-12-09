import type { Meta, StoryObj } from '@storybook/react-vite';
import type { TripPlan } from '@/engine/market/haulingPlan';
import { HaulingFillList, HaulingTripSummary } from './HaulingTripRail';

const PLAN: TripPlan = {
  lines: [],
  totals: { volumeM3: 837, cost: 24_789_423_482, profit: 3_661_893_079, items: 120 },
  binding: 'slots',
  holds: [{ kind: 'general', capacityM3: 64_500, usedM3: 837 }],
};

const noop = () => undefined;

function Rail({ plannedFree, onFindInstant }: { plannedFree: number; onFindInstant?: () => void }) {
  return (
    <div className="flex w-[380px] max-w-full flex-col gap-3 p-3">
      <HaulingTripSummary
        plan={PLAN}
        cargoSet
        laneLabel="Jita to Amarr"
        fromSystemId={null}
        toSystemId={null}
        cargoControl={null}
        cargoValueAfterFill={null}
        freeM3={63_663}
        orderSlots={{ free: plannedFree, total: 125 }}
        actualFreeSlots={120}
        onSlotLimit={noop}
      />
      <HaulingFillList
        freeM3={63_663}
        status="idle"
        batch={0}
        runningFreeM3={null}
        reason={null}
        underMaxPrice={false}
        leftM3={63_663}
        canFindMore={false}
        added={null}
        items={[]}
        ticked={new Set()}
        onToggle={noop}
        onFind={noop}
        onFindInstant={onFindInstant}
        onMore={noop}
        onStop={noop}
        onAdd={noop}
        tickedTotals={{ count: 0, volumeM3: 0, cost: 0, profit: 0 }}
        holdAfter={null}
      />
    </div>
  );
}

const meta = {
  title: 'market/HaulingTripRail',
  component: Rail,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Rail>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SlotsAreTheLimit: Story = {
  args: { plannedFree: 120, onFindInstant: noop },
};

export const PlanningForMoreSlots: Story = {
  args: { plannedFree: 160, onFindInstant: noop },
};
