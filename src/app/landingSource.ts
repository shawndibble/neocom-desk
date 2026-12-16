export const LANDING_SOURCES = [
  'youtube',
  'instagram',
  'reddit',
  'forums',
  'discord',
  'uni',
  'email',
  'creator',
] as const;

export type LandingSource = (typeof LANDING_SOURCES)[number];

const PARAM = 'src';

let pending: LandingSource | undefined;

function isLandingSource(value: string): value is LandingSource {
  return (LANDING_SOURCES as readonly string[]).includes(value);
}

export function landingSourceFrom(search: string): LandingSource | undefined {
  const value = new URLSearchParams(search).get(PARAM)?.toLowerCase();
  return value && isLandingSource(value) ? value : undefined;
}

export function captureLandingSource(
  location: Pick<Location, 'pathname' | 'search' | 'hash'> = window.location,
  history: Pick<History, 'state' | 'replaceState'> = window.history
): void {
  const params = new URLSearchParams(location.search);
  if (!params.has(PARAM)) return;
  pending = landingSourceFrom(location.search);
  params.delete(PARAM);
  const rest = params.toString();
  history.replaceState(
    history.state,
    '',
    `${location.pathname}${rest ? `?${rest}` : ''}${location.hash}`
  );
}

export function takeLandingSource(): LandingSource | undefined {
  const source = pending;
  pending = undefined;
  return source;
}
