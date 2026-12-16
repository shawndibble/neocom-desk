import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CaptureResult } from 'posthog-js/dist/module.slim.no-external';

const posthog = vi.hoisted(() => ({
  failImport: true,
  init: vi.fn(),
  capture: vi.fn(),
}));

vi.mock('posthog-js/dist/module.slim.no-external', () => {
  if (posthog.failImport) throw new TypeError('Failed to fetch dynamically imported module');
  return { default: { init: posthog.init, capture: posthog.capture } };
});

function stubLocation(origin: string) {
  vi.stubGlobal('window', { location: { origin } });
}

function setup(failImport: boolean) {
  vi.resetModules();
  vi.stubEnv('MODE', 'production');
  vi.stubEnv('VITE_POSTHOG_KEY', 'phc_abc');
  stubLocation('https://neocomdesk.com');
  posthog.failImport = failImport;
  posthog.init.mockClear();
  posthog.capture.mockClear();
}

function teardown() {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
}

function initConfig(): Record<string, unknown> {
  return posthog.init.mock.calls[0][1] as Record<string, unknown>;
}

function beforeSend(): (cr: CaptureResult) => CaptureResult | null {
  return initConfig().before_send as (cr: CaptureResult) => CaptureResult | null;
}

function result(properties: Record<string, unknown>, extra: Partial<CaptureResult> = {}) {
  return { uuid: 'u', event: '$pageview', properties, ...extra } as CaptureResult;
}

describe('analytics when the PostHog chunk fails to load', () => {
  beforeEach(() => setup(true));
  afterEach(teardown);

  it('resolves instead of rejecting, so a page view never surfaces an unhandled rejection', async () => {
    const { trackPageView } = await import('./analytics');
    await expect(trackPageView('/market/browser')).resolves.toBeUndefined();
  });

  it('resolves for a feature event too', async () => {
    const { trackFeature } = await import('./analytics');
    await expect(trackFeature('alerts_grant', { step: 'failed' })).resolves.toBeUndefined();
  });

  it('does not cache a failed load, so a later page view tries again', async () => {
    const { trackPageView } = await import('./analytics');
    await trackPageView('/market/browser');

    posthog.failImport = false;
    vi.resetModules();
    await trackPageView('/market/orders');

    expect(posthog.capture).toHaveBeenCalledWith(
      '$pageview',
      expect.objectContaining({ page_path: '/market/orders' })
    );
  });
});

describe('analytics privacy', () => {
  beforeEach(() => setup(false));
  afterEach(teardown);

  async function init() {
    const { trackPageView } = await import('./analytics');
    await trackPageView('/ships', 'Ships — Neocom Desk');
  }

  it('turns off every automatic collector and every extra product', async () => {
    await init();
    expect(initConfig()).toEqual(
      expect.objectContaining({
        autocapture: false,
        capture_pageview: false,
        capture_pageleave: false,
        capture_dead_clicks: false,
        capture_heatmaps: false,
        capture_exceptions: false,
        rageclick: false,
        disable_session_recording: true,
        disable_surveys: true,
        disable_conversations: true,
        disable_web_experiments: true,
        advanced_disable_flags: true,
        disable_external_dependency_loading: true,
        person_profiles: 'never',
        save_referrer: false,
        save_campaign_params: false,
        respect_dnt: true,
      })
    );
  });

  it('reports the route pattern, never the real address', async () => {
    await init();
    const sent = beforeSend()(
      result({
        $current_url: 'https://neocomdesk.com/s/abc234?pilot=Alice#x',
        $pathname: '/s/abc234',
        $host: 'neocomdesk.com',
      })
    );
    expect(sent?.properties.$current_url).toBe('https://neocomdesk.com/ships');
    expect(sent?.properties.$pathname).toBe('/ships');
    expect(JSON.stringify(sent)).not.toMatch(/abc234|Alice|#x/);
  });

  it('asks PostHog to skip the GeoIP lookup on every event', async () => {
    await init();
    const sent = beforeSend()(result({ $pathname: '/ships' }));
    expect(sent?.properties.$geoip_disable).toBe(true);
  });

  it('lets the landing source through the scrub', async () => {
    await init();
    const sent = beforeSend()(result({ landing_source: 'youtube' }));
    expect(sent?.properties.landing_source).toBe('youtube');
  });

  it('strips the previous page path and the document title', async () => {
    await init();
    const sent = beforeSend()(
      result({
        $prev_pageview_pathname: '/s/abc234',
        title: 'Fit: Alice Tengu',
        page_title: 'Ships',
      })
    );
    expect(JSON.stringify(sent)).not.toMatch(/abc234|Alice/);
    expect(sent?.properties.page_title).toBe('Ships');
  });

  it('strips referrers, campaign and session-entry addresses from properties and person sets', async () => {
    await init();
    const sent = beforeSend()(
      result(
        {
          $referrer: 'https://example.com/?q=1',
          $referring_domain: 'example.com',
          $session_entry_url: 'https://neocomdesk.com/s/abc234',
          $session_entry_pathname: '/s/abc234',
          $session_entry_referrer: 'https://example.com',
          $initial_current_url: 'https://neocomdesk.com/s/abc234',
          utm_source: 'x',
          gclid: 'y',
        },
        {
          $set_once: { $initial_referrer: 'https://example.com', $initial_pathname: '/s/abc234' },
          $set: { $referrer: 'https://example.com' },
        }
      )
    );
    expect(JSON.stringify(sent)).not.toMatch(/example\.com|abc234|utm_source|gclid/);
  });

  it('tags a pageview with the character bucket, display mode and app version', async () => {
    vi.stubGlobal('window', {
      location: { origin: 'https://neocomdesk.com' },
      matchMedia: () => ({ matches: true }),
    });
    await init();
    expect(posthog.capture).toHaveBeenCalledWith(
      '$pageview',
      expect.objectContaining({
        page: '/ships',
        characters: '0',
        visitor: true,
        display_mode: 'standalone',
        app_version: expect.any(String),
      })
    );
  });

  it('drops the visitor flag once a Character exists', async () => {
    const { db } = await import('@/db');
    await db.characters.put({ characterId: 1, name: 'P', ownerHash: 'h', addedAt: 0 });
    const { trackPageView } = await import('./analytics');
    await trackPageView('/ships');
    const view = posthog.capture.mock.calls.find(([name]) => name === '$pageview');
    expect(view?.[1]).not.toHaveProperty('visitor');
    await db.characters.clear();
  });

  it('tags only the first pageview with the allowlisted landing source', async () => {
    const { captureLandingSource } = await import('./landingSource');
    captureLandingSource(
      { pathname: '/ships', search: '?src=youtube', hash: '' },
      { state: null, replaceState: vi.fn() }
    );
    const { trackPageView } = await import('./analytics');
    await trackPageView('/ships');
    await trackPageView('/market/browser');
    const views = posthog.capture.mock.calls.filter(([name]) => name === '$pageview');
    expect(views[0][1]).toEqual(expect.objectContaining({ landing_source: 'youtube' }));
    expect(views[1][1]).not.toHaveProperty('landing_source');
  });

  it('reports how long the page just left was open, on the page it names', async () => {
    const { trackPageView } = await import('./analytics');
    await trackPageView('/a');
    await trackPageView('/b');
    expect(posthog.capture).toHaveBeenCalledWith(
      'page_left',
      expect.objectContaining({ page: '/a', seconds: expect.any(Number) })
    );
  });

  it('pins the address of an event to the page it names, not the one now open', async () => {
    await init();
    const sent = beforeSend()(result({ page: '/old', $current_url: 'https://neocomdesk.com/s/x' }));
    expect(sent?.properties.$current_url).toBe('https://neocomdesk.com/old');
  });

  it('takes events from low-level code once the analytics module is loaded', async () => {
    const { reportUsage } = await import('@/lib/reportUsage');
    reportUsage('text_copied', {});
    await import('./analytics');
    reportUsage('text_copied', {});
    await vi.waitFor(() =>
      expect(posthog.capture).toHaveBeenCalledWith('text_copied', expect.anything())
    );
  });

  it('sends a feature event with only its typed properties', async () => {
    const { trackFeature } = await import('./analytics');
    await trackFeature('widget_added', { widget: 'wallet' });
    expect(posthog.capture).toHaveBeenCalledWith(
      'widget_added',
      expect.objectContaining({ widget: 'wallet' })
    );
  });
});

describe('analytics switch', () => {
  beforeEach(async () => {
    setup(false);
    const { db } = await import('@/db');
    await db.settings.delete('analyticsEnabled');
  });
  afterEach(teardown);

  it('sends nothing and never loads PostHog when the stored switch is off', async () => {
    const { db } = await import('@/db');
    await db.settings.put({ key: 'analyticsEnabled', value: false });
    const { trackPageView, trackFeature } = await import('./analytics');
    await trackPageView('/market/browser');
    await trackFeature('alerts_grant', { step: 'failed' });
    expect(posthog.init).not.toHaveBeenCalled();
    expect(posthog.capture).not.toHaveBeenCalled();
  });

  it('stops capturing when switched off mid-session and resumes when switched back on', async () => {
    const { trackPageView, trackFeature } = await import('./analytics');
    const { useAnalyticsEnabled } = await import('./analyticsPref');
    await trackPageView('/a');
    expect(posthog.capture).toHaveBeenCalledTimes(1);

    await useAnalyticsEnabled.getState().setValue(false);
    await trackPageView('/b');
    await trackFeature('feeder_grant', { step: 'on' });
    expect(posthog.capture).toHaveBeenCalledTimes(1);

    await useAnalyticsEnabled.getState().setValue(true);
    await trackFeature('feeder_grant', { step: 'on' });
    expect(posthog.capture).toHaveBeenCalledWith(
      'feeder_grant',
      expect.objectContaining({ step: 'on' })
    );
    expect(posthog.capture).not.toHaveBeenCalledWith('page_left', expect.anything());
  });

  it('initialises once for many events', async () => {
    const { trackPageView, trackFeature } = await import('./analytics');
    await trackPageView('/a');
    await trackFeature('alerts_grant', { step: 'on' });
    expect(posthog.init).toHaveBeenCalledTimes(1);
  });
});
