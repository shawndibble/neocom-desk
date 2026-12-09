export type GrantStep = 'on' | 'failed' | 'cancelled' | 'mismatch';

export interface FeatureEvents {
  widget_added: { widget: string };
  widget_removed: { widget: string };
  alerts_grant: { step: GrantStep };
  corp_sync_grant: { step: GrantStep };
  feeder_grant: { step: GrantStep };
}

export type FeatureEventName = keyof FeatureEvents;
