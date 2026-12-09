export type GrantStep = 'on' | 'failed' | 'cancelled' | 'mismatch';

export type SizeBucket = '0' | '1' | '2-3' | '4-6' | '7-20' | '21+';

export function sizeBucket(count: number): SizeBucket {
  if (count <= 0) return '0';
  if (count === 1) return '1';
  if (count <= 3) return '2-3';
  if (count <= 6) return '4-6';
  if (count <= 20) return '7-20';
  return '21+';
}

export interface FeatureEvents {
  page_left: { page: string; seconds: number };
  widget_added: { widget: string };
  widget_removed: { widget: string };
  widget_resized: { widget: string };
  widget_duplicated: { widget: string };
  board_customize: { step: 'started' | 'done' | 'cancelled' };
  alerts_grant: { step: GrantStep };
  corp_sync_grant: { step: GrantStep };
  feeder_grant: { step: GrantStep };
  character_added: { first: boolean; characters: SizeBucket; scopes: number };
  character_removed: { characters: SizeBucket };
  all_characters_logged_out: { characters: SizeBucket };
  setting_changed: { setting: string; enabled?: boolean };
  table_sorted: { column: string; direction: 'asc' | 'desc' };
  table_exported: { format: 'csv' | 'xlsx' | 'clipboard'; rows: SizeBucket };
  search_used: Record<never, never>;
  filter_changed: Record<never, never>;
  dialog_opened: { kind: 'modal' | 'slideover' };
  text_copied: Record<never, never>;
  file_downloaded: { extension: string };
  external_link_clicked: { host: string };
  share_link_created: { type: string };
  load_failed: Record<never, never>;
  reauth_prompted: Record<never, never>;
  render_error: Record<never, never>;
  app_installed: Record<never, never>;
  notification_permission: { outcome: string };
}

export type FeatureEventName = keyof FeatureEvents;
