import type { CaptureResult, PostHog } from 'posthog-js';
import { useAnalyticsEnabled } from './analyticsPref';
import { whenPageIdle } from './analyticsIdle';
import type { FeatureEventName, FeatureEvents } from './featureEvents';

export interface AnalyticsEnv {
  MODE?: string;
  VITE_POSTHOG_KEY?: string;
  VITE_POSTHOG_HOST?: string;
  DEV?: boolean;
  VITE_FIREBASE_EMULATORS?: string;
}

const DEFAULT_HOST = 'https://us.i.posthog.com';

const PRIVATE_KEYS =
  /^(\$referrer|\$referring_domain|\$initial_.*|\$session_entry_.*|\$prev_pageview_pathname|title|utm_.*|gclid|fbclid|msclkid)$/;

export function isAnalyticsConfigured(env: AnalyticsEnv = import.meta.env): boolean {
  if (env.DEV && env.VITE_FIREBASE_EMULATORS === '1') return false;
  return env.MODE !== 'test' && Boolean(env.VITE_POSTHOG_KEY);
}

let currentPagePath: string | undefined;

function withoutPrivateKeys<T extends Record<string, unknown> | undefined>(bag: T): T {
  if (!bag) return bag;
  return Object.fromEntries(Object.entries(bag).filter(([key]) => !PRIVATE_KEYS.test(key))) as T;
}

function scrub(result: CaptureResult): CaptureResult {
  const properties = withoutPrivateKeys(result.properties);
  if (currentPagePath === undefined) {
    delete properties.$current_url;
    delete properties.$pathname;
  } else {
    properties.$current_url = pageLocationFor(window.location, currentPagePath);
    properties.$pathname = currentPagePath;
  }
  return {
    ...result,
    properties,
    $set: withoutPrivateKeys(result.$set),
    $set_once: withoutPrivateKeys(result.$set_once),
  };
}

let analyticsPromise: Promise<PostHog | null> | undefined;

async function loadAnalytics(): Promise<PostHog | null> {
  if (!isAnalyticsConfigured()) return null;
  const { default: posthog } = await import('posthog-js');
  posthog.init(import.meta.env.VITE_POSTHOG_KEY ?? '', {
    api_host: import.meta.env.VITE_POSTHOG_HOST || DEFAULT_HOST,
    persistence: 'localStorage',
    person_profiles: 'never',
    ip: false,
    respect_dnt: true,
    autocapture: false,
    rageclick: false,
    capture_pageview: false,
    capture_pageleave: false,
    capture_dead_clicks: false,
    capture_heatmaps: false,
    capture_exceptions: false,
    capture_performance: false,
    disable_session_recording: true,
    disable_surveys: true,
    disable_conversations: true,
    disable_web_experiments: true,
    advanced_disable_flags: true,
    disable_external_dependency_loading: true,
    save_referrer: false,
    save_campaign_params: false,
    before_send: scrub,
  });
  return posthog;
}

function getAnalyticsInstance(): Promise<PostHog | null> {
  analyticsPromise ??= loadAnalytics().catch((error: unknown) => {
    analyticsPromise = undefined;
    throw error;
  });
  return analyticsPromise;
}

export function pageLocationFor(location: Pick<Location, 'origin'>, pagePath: string): string {
  return location.origin + pagePath;
}

async function withAnalytics(send: (posthog: PostHog) => void): Promise<void> {
  if (!isAnalyticsConfigured()) return;
  await useAnalyticsEnabled.getState().hydrate();
  if (!useAnalyticsEnabled.getState().value) return;
  await whenPageIdle();
  if (!useAnalyticsEnabled.getState().value) return;
  try {
    const posthog = await getAnalyticsInstance();
    if (posthog) send(posthog);
  } catch {
    return;
  }
}

export function trackPageView(pagePath: string, pageTitle?: string): Promise<void> {
  currentPagePath = pagePath;
  return withAnalytics((posthog) =>
    posthog.capture('$pageview', {
      page_path: pagePath,
      page_title: pageTitle,
    })
  );
}

export function trackFeature<Name extends FeatureEventName>(
  name: Name,
  properties: FeatureEvents[Name]
): Promise<void> {
  return withAnalytics((posthog) => posthog.capture(name, properties));
}
