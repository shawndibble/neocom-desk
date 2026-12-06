import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { buildAppraisal, type AppraisalItem } from '@/engine/market/appraisal';
import {
  appraisalSellGroups,
  type AppraisalSellPlanOptions,
} from '@/engine/market/appraisalSellGroups';
import { ZERO_STANDINGS } from '@/engine/market/standings';
import { AppraisalSellPlan } from './AppraisalSellPlan';
import type { CopyListTexts } from './useAppraisalCopyLists';

const ITEM: AppraisalItem = {
  typeId: 1,
  name: 'Hobgoblin II',
  quantity: 20,
  buy: 100_000,
  sell: 200_000,
};

function lists(
  listText: string,
  items: AppraisalItem[] = [ITEM],
  options: Partial<AppraisalSellPlanOptions> = {}
): CopyListTexts {
  const empty = { count: 0, text: '' };
  return {
    sellNow: empty,
    list: { count: 1, text: listText },
    refine: empty,
    turnIn: empty,
    multibuy: empty,
    traders: [],
    groups: appraisalSellGroups(buildAppraisal(items, 100), {
      refineBasis: 'buy',
      fees: { accountingLevel: 0, brokerRelationsLevel: 0, standing: ZERO_STANDINGS },
      pricePercent: 100,
      ...options,
    }),
  };
}

function plan(copyLists: CopyListTexts) {
  return (
    <AppraisalSellPlan
      open
      onClose={() => {}}
      copyLists={copyLists}
      onCopy={async () => true}
      settings={{
        minGain: { unit: 'isk', value: 0 },
        onMinGainChange: () => {},
        freeSlots: null,
        slotsOverride: null,
        orderSlots: null,
        onFreeSlotsChange: () => {},
      }}
      clearOut={false}
      onClearOutChange={() => {}}
      sales={() => null}
    />
  );
}

describe('AppraisalSellPlan', () => {
  it('drops a Copied mark once the copied list changes', async () => {
    const { rerender } = render(plan(lists('Hobgoblin II\t199900')));
    const section = screen.getByRole('region', { name: /Sell order/ });
    await userEvent.click(within(section).getByRole('button', { name: 'Copy list' }));
    expect(within(section).getAllByText('Copied')).not.toHaveLength(0);

    rerender(plan(lists('Hobgoblin II\t189900')));
    expect(
      within(screen.getByRole('heading', { name: /Sell order/ })).queryByText('Copied')
    ).not.toBeInTheDocument();
  });

  it('marks each Sell now row with why it is not a sell order, and keys the marks', () => {
    const narrow = { typeId: 2, name: 'Warrior II', quantity: 20, buy: 100_000, sell: 100_500 };
    const unlisted = { typeId: 3, name: 'Acolyte II', quantity: 20, buy: 100_000, sell: null };
    render(plan(lists('Hobgoblin II\t199900', [ITEM, narrow, unlisted])));
    const sellNow = screen.getByRole('region', { name: /Sell now/ });
    expect(
      within(sellNow).getByRole('img', { name: /ISK less after broker fee/ })
    ).toBeInTheDocument();
    expect(
      within(sellNow).getByRole('img', { name: /Nobody sells this here/ })
    ).toBeInTheDocument();
    expect(within(sellNow).getByText('Pays less listed')).toBeInTheDocument();
    expect(within(sellNow).getByText('No sell orders')).toBeInTheDocument();
    const list = screen.getByRole('region', { name: /Sell order/ });
    expect(within(list).queryByRole('img')).not.toBeInTheDocument();
  });

  it('marks a sell order that gains too little, or found no free slot', () => {
    const { unmount } = render(
      plan(lists('', [ITEM], { minGain: { unit: 'isk', value: 100_000_000 } }))
    );
    const sellNow = screen.getByRole('region', { name: /Sell now/ });
    expect(
      within(sellNow).getByRole('img', { name: /below your minimum gain/ })
    ).toBeInTheDocument();
    unmount();
    render(plan(lists('', [ITEM], { freeSlots: 0, clearOut: true })));
    expect(
      within(screen.getByRole('region', { name: /Sell now/ })).getByRole('img', {
        name: /no order slot is free/,
      })
    ).toBeInTheDocument();
  });

  it('sorts each section by item name first', () => {
    const items = [
      { typeId: 4, name: 'Warrior II', quantity: 1, buy: 100_000, sell: 200_000 },
      { typeId: 5, name: 'Acolyte II', quantity: 1, buy: 100_000, sell: 200_000 },
    ];
    render(plan(lists('', items)));
    const rows = within(screen.getByRole('region', { name: /Sell order/ })).getAllByRole('row');
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('Item'),
      expect.stringContaining('Acolyte II'),
      expect.stringContaining('Warrior II'),
    ]);
  });
});
