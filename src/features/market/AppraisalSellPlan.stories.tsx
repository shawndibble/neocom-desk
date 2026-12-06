import { useMemo, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { buildAppraisal, type AppraisalItem } from '@/engine/market/appraisal';
import type { MinListGain } from '@/engine/market/appraisalSellGroups';
import { ZERO_STANDINGS } from '@/engine/market/standings';
import type { AppraisalOutcome } from './appraisalData';
import { AppraisalSellPlan } from './AppraisalSellPlan';
import { useAppraisalCopyLists } from './useAppraisalCopyLists';

const ore = (typeId: number, name: string, quantity: number, buy: number, refined: number) => ({
  typeId,
  name,
  quantity,
  buy,
  sell: buy * 1.4,
  refine: { valueAtFullPrice: refined, pricedAll: true, unitsLeftOver: 0 },
});

const ITEMS: AppraisalItem[] = [
  ore(1230, 'Veldspar', 48_000, 10, 1_300_000),
  ore(1228, 'Scordite', 31_200, 14, 1_560_000),
  ore(1224, 'Pyroxeres', 6_100, 52, 1_050_000),
  { typeId: 2048, name: 'Damage Control II', quantity: 2, buy: 980_000, sell: 1_005_000 },
  { typeId: 380, name: 'Large Shield Extender II', quantity: 3, buy: 2_400_000, sell: 3_400_000 },
  {
    typeId: 22291,
    name: 'Ballistic Control System II',
    quantity: 4,
    buy: 1_650_000,
    sell: 2_460_000,
  },
  {
    typeId: 2281,
    name: 'Adaptive Invulnerability Field II',
    quantity: 4,
    buy: 1_480_000,
    sell: 2_220_000,
  },
  { typeId: 23527, name: 'Drone Damage Amplifier II', quantity: 5, buy: 950_000, sell: 1_440_000 },
  { typeId: 519, name: 'Gyrostabilizer II', quantity: 5, buy: 1_100_000, sell: 1_600_000 },
  { typeId: 2410, name: 'Heavy Missile Launcher II', quantity: 6, buy: 760_000, sell: 1_110_000 },
  { typeId: 28668, name: 'Nanite Repair Paste', quantity: 300, buy: 11_000, sell: 11_100 },
  { typeId: 25598, name: 'Charred Micro Circuit', quantity: 42, buy: 55_000, sell: 55_500 },
  { typeId: 21922, name: 'Republic Fleet EMP M', quantity: 12_000, buy: 900, sell: 1_300 },
  { typeId: 25607, name: 'Intact Armor Plates', quantity: 30, buy: 170_000, sell: 260_000 },
  {
    typeId: 12058,
    name: 'Medium Capacitor Booster II',
    quantity: 4,
    buy: 700_000,
    sell: 1_050_000,
  },
];

const SOLD_PER_DAY: Record<number, number> = { 21922: 480, 25607: 2 };
const sales = (typeId: number) => ({
  perDay: SOLD_PER_DAY[typeId] ?? 5_000,
  daysWithTrades: 30,
  rarely: false,
});
const ORDER_SLOTS = { limit: 65, open: 59, free: 6 };

const RESULT: AppraisalOutcome = {
  appraisal: buildAppraisal(ITEMS, 100),
  unmatched: [],
  implantBonusPct: 0,
  refinesOreOrIce: true,
  accountingLevel: 4,
  brokerRelationsLevel: 4,
  pricesUnreachable: false,
};

function Harness({ clearOut: initialClearOut = false }: { clearOut?: boolean }) {
  const [minGain, setMinGain] = useState<MinListGain>({ unit: 'isk', value: 0 });
  const [slotsOverride, setSlotsOverride] = useState<number | null>(null);
  const [clearOut, setClearOut] = useState(initialClearOut);
  const freeSlots = slotsOverride ?? ORDER_SLOTS.free;
  const settings = useMemo(
    () => ({ freeSlots, minGain, clearOut, sales }),
    [freeSlots, minGain, clearOut]
  );
  const { copyLists, handleCopy } = useAppraisalCopyLists({
    result: RESULT,
    owned: null,
    refineBasis: 'buy',
    standing: ZERO_STANDINGS,
    pricePercent: 100,
    settleLive: async () => RESULT,
    settings,
  });
  return (
    <AppraisalSellPlan
      open
      onClose={() => {}}
      copyLists={copyLists}
      onCopy={handleCopy}
      settings={{
        minGain,
        onMinGainChange: setMinGain,
        freeSlots,
        slotsOverride,
        orderSlots: ORDER_SLOTS,
        onFreeSlotsChange: setSlotsOverride,
      }}
      clearOut={clearOut}
      onClearOutChange={setClearOut}
      sales={sales}
    />
  );
}

const meta = {
  title: 'market/AppraisalSellPlan',
  component: Harness,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Desktop: Story = {};

export const Phone: Story = {
  globals: { viewport: { value: 'mobile1', isRotated: false } },
};

export const SellEverythingNow: Story = {
  args: { clearOut: true },
};
