import type { FeatureEventName, FeatureEvents } from '@/app/featureEvents';

type UsageSink = <Name extends FeatureEventName>(
  name: Name,
  properties: FeatureEvents[Name]
) => void;

let sink: UsageSink | null = null;

export function setUsageSink(next: UsageSink | null): void {
  sink = next;
}

export function reportUsage<Name extends FeatureEventName>(
  name: Name,
  properties: FeatureEvents[Name]
): void {
  sink?.(name, properties);
}
