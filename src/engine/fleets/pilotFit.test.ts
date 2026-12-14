import { describe, expect, it } from 'vitest';
import { attendanceEft, pilotEft } from './pilotFit';
import { opFixture, signUpFixture } from './testOps';

const fit = {
  id: 'fit-a',
  name: 'Ferox Rails',
  shipTypeId: 10,
  role: 'dps' as const,
  wanted: null,
  eft: '[Ferox, Ferox Rails]',
};

describe('pilotEft', () => {
  const op = opFixture({ fits: [fit] });

  it('prefers the fit text the pilot brought', () => {
    expect(pilotEft(op, { fitId: 'fit-a', eft: '[Ferox, Own]' })).toBe('[Ferox, Own]');
  });

  it('falls back to the doctrine fit the pilot picked', () => {
    expect(pilotEft(op, { fitId: 'fit-a', eft: null })).toBe('[Ferox, Ferox Rails]');
  });

  it('has nothing for a pilot with no fit', () => {
    expect(pilotEft(op, { fitId: null, eft: null })).toBeNull();
  });
});

describe('attendanceEft', () => {
  const entry = signUpFixture(2, { shipTypeId: 10, fitId: null, eft: '[Ferox, Mine]' });

  it('uses the sign-up fit while the pilot flies that hull', () => {
    expect(attendanceEft(opFixture({ signUps: [entry] }), 2, 10)).toBe('[Ferox, Mine]');
  });

  it('prefers the waitlist entry over an older sign-up', () => {
    const op = opFixture({
      signUps: [entry],
      waiting: [signUpFixture(2, { shipTypeId: 10, fitId: null, eft: '[Ferox, Later]' })],
    });
    expect(attendanceEft(op, 2, 10)).toBe('[Ferox, Later]');
  });

  it('has nothing once the pilot changed hulls or never gave a fit', () => {
    expect(attendanceEft(opFixture({ signUps: [entry] }), 2, 11)).toBeNull();
    expect(attendanceEft(opFixture({ signUps: [entry] }), 3, 10)).toBeNull();
  });
});
