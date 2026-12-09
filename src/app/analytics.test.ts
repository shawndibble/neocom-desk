import { describe, expect, it } from 'vitest';
import { isAnalyticsConfigured } from './analytics';

describe('isAnalyticsConfigured', () => {
  it('is off under the Firebase emulators, even with a key', () => {
    const env = { MODE: 'development', VITE_POSTHOG_KEY: 'phc_abc' };
    expect(isAnalyticsConfigured({ ...env, DEV: true, VITE_FIREBASE_EMULATORS: '1' })).toBe(false);
    expect(isAnalyticsConfigured({ ...env, DEV: true })).toBe(true);
  });

  it('is on in production with a key', () => {
    expect(isAnalyticsConfigured({ MODE: 'production', VITE_POSTHOG_KEY: 'phc_abc' })).toBe(true);
  });

  it('is off with no key or an empty one', () => {
    expect(isAnalyticsConfigured({ MODE: 'production', VITE_POSTHOG_KEY: '' })).toBe(false);
    expect(isAnalyticsConfigured({ MODE: 'production' })).toBe(false);
  });

  it('is off in tests', () => {
    expect(isAnalyticsConfigured({ MODE: 'test', VITE_POSTHOG_KEY: 'phc_abc' })).toBe(false);
  });

  it('is off in the test runner by default', () => {
    expect(isAnalyticsConfigured()).toBe(false);
  });
});
