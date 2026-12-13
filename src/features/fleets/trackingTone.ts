import type { PillTone } from '@/components/ui/Pill';
import type { TrackingView } from '@/engine/fleets/opView';

export const TRACKING_TONE: Record<TrackingView, PillTone> = {
  running: 'success',
  paused: 'warning',
  'fleet-gone': 'warning',
  'boss-changed': 'warning',
  'not-boss': 'warning',
  unreachable: 'warning',
  'no-access': 'warning',
  stopped: 'neutral',
  off: 'neutral',
  'by-other': 'success',
  live: 'neutral',
};
