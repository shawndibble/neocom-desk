export type ActivityTag = 'manufacturing' | 'reaction' | 'invention';

export const ACTIVITY_PILL_CLASS: Record<ActivityTag, string> = {
  manufacturing:
    'border-activity-manufacturing/45 bg-activity-manufacturing/10 text-activity-manufacturing',
  reaction: 'border-activity-reaction/45 bg-activity-reaction/10 text-activity-reaction',
  invention: 'border-activity-invention/45 bg-activity-invention/10 text-activity-invention',
};
