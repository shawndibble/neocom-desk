import { describe, expect, it } from 'vitest';
import '@/i18n';
import i18n from '@/i18n';
import { basisPriceHint, basisSummary, valueOnWord } from './basisLabel';
import type { ValueBasis } from './overviewView';

const basis = (overrides: Partial<ValueBasis> = {}): ValueBasis => ({
  hubName: 'Amarr',
  valueOn: 'buy',
  pricesFrom: 'mined',
  percent: 100,
  ...overrides,
});

describe('valueOnWord', () => {
  it('names each side of the book', () => {
    expect(valueOnWord(i18n.t, 'buy')).toBe('buy');
    expect(valueOnWord(i18n.t, 'split')).toBe('split');
    expect(valueOnWord(i18n.t, 'sell')).toBe('sell');
  });
});

describe('basisSummary', () => {
  it('names the side and the mined day', () => {
    expect(basisSummary(i18n.t, basis({ valueOn: 'sell' }))).toBe(
      'of sell orders, on the day mined'
    );
  });

  it('names split and a now source', () => {
    expect(basisSummary(i18n.t, basis({ valueOn: 'split', pricesFrom: 'now' }))).toBe(
      "halfway between buy and sell orders, at today's live price for every day"
    );
  });
});

describe('basisPriceHint', () => {
  const TODAY = '2026-09-20';

  it('says today or yesterday may be live until the day is published', () => {
    expect(basisPriceHint(i18n.t, basis(), '2026-09-19', TODAY)).toBe(
      "Amarr buy on 2026-09-19, not today's price. Ore is priced as its compressed form. Until that day's closing price is published, it uses today's live price."
    );
    expect(basisPriceHint(i18n.t, basis({ pricesFrom: 'now' }), TODAY, TODAY)).not.toContain(
      'Until'
    );
  });

  it.each([90, 110])('folds in a %d%% percent', (percent) => {
    expect(basisPriceHint(i18n.t, basis({ percent }), '2026-09-08', TODAY)).toBe(
      `${percent}% of Amarr buy on 2026-09-08, not today's price. Ore is priced as its compressed form.`
    );
  });

  it("says a now source uses today's live price, not the mined day's", () => {
    expect(
      basisPriceHint(
        i18n.t,
        basis({ valueOn: 'split', pricesFrom: 'now', percent: 90 }),
        '2026-09-08',
        TODAY
      )
    ).toBe(
      "90% of today's live Amarr split price, not the price on 2026-09-08. Ore is priced as its compressed form."
    );
  });
});
