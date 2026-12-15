import { describe, expect, it } from 'vitest';
import { REQUEST_DELTA_MARGIN_MS, requestDeltaSince, type CommunityRequest } from './requests';

const active = (lastActivityAt: number) => ({ lastActivityAt }) as CommunityRequest;
const HOUR = 60 * REQUEST_DELTA_MARGIN_MS;

describe('requestDeltaSince', () => {
  it('starts a margin before the newest activity held', () => {
    expect(requestDeltaSince([active(HOUR), active(2 * HOUR)])).toBe(
      2 * HOUR - REQUEST_DELTA_MARGIN_MS
    );
  });

  it('never goes below the floor, even with nothing held', () => {
    expect(requestDeltaSince([], HOUR)).toBe(HOUR);
    expect(requestDeltaSince([active(HOUR)], HOUR)).toBe(HOUR);
    expect(requestDeltaSince([])).toBe(0);
  });
});
