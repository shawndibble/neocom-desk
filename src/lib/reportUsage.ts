import type { FeatureEventName, FeatureEvents } from '@/app/featureEvents';

export function reportUsage<Name extends FeatureEventName>(
  name: Name,
  properties: FeatureEvents[Name]
): void {
  void import('@/app/analytics').then(
    (analytics) => analytics.trackFeature(name, properties),
    () => undefined
  );
}
