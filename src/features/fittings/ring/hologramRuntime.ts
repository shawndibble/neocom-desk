import type { Hologram } from '@neocomdesk/eve-ship-hologram';
import { HOLOGRAM_URLS } from './skinsUrl';

let loading: Promise<Hologram> | null = null;

export function loadHologram(): Promise<Hologram> {
  loading ??= import('@neocomdesk/eve-ship-hologram').then(
    ({ createHologram }) => createHologram(HOLOGRAM_URLS),
    (error: unknown) => {
      loading = null;
      throw error;
    }
  );
  return loading;
}
