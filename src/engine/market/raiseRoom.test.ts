import { describe, expect, it } from 'vitest';
import { raiseRoom } from './raiseRoom';
import type { CompetingOrder } from './undercut';

const MINE = { orderId: 1, price: 100, locationId: 10, volumeRemain: 1000 };
const RATES = { brokerPct: 1.5, taxPct: 3.375, advancedBrokerRelationsLevel: 5 };

function ask(orderId: number, price: number, over: Partial<CompetingOrder> = {}): CompetingOrder {
  return {
    orderId,
    price,
    locationId: 10,
    systemId: 1,
    volumeRemain: 5,
    isBuyOrder: false,
    ...over,
  };
}

const run = (competitors: CompetingOrder[], own: number[] = [], mine = MINE) =>
  raiseRoom(mine, competitors, new Set(own), RATES);

describe('raiseRoom', () => {
  it('names the legal price under the next seller and the gain net of tax and fee', () => {
    const result = run([ask(1, 100), ask(2, 130), ask(3, 150)]);
    expect(result?.price).toBe(129.9);
    expect(result?.netGain).toBeCloseTo(29_900 * 0.96625 - (129_900 * 0.003 + 29_900 * 0.015), 6);
  });

  it('says nothing when the gain does not cover the fee', () => {
    expect(run([ask(2, 100.3)])).toBeNull();
  });

  it('says nothing when another seller here is cheaper or tied', () => {
    expect(run([ask(2, 99), ask(3, 150)])).toBeNull();
    expect(run([ask(2, 100), ask(3, 150)])).toBeNull();
  });

  it('says nothing when no other seller is at this station', () => {
    expect(run([ask(1, 100), ask(2, 150, { locationId: 11 })])).toBeNull();
    expect(run([ask(2, 150, { isBuyOrder: true })])).toBeNull();
  });

  it("ignores the player's other orders, cheaper or dearer", () => {
    expect(run([ask(2, 90), ask(3, 110), ask(4, 150)], [2, 3])?.price).toBe(149.9);
  });
});
