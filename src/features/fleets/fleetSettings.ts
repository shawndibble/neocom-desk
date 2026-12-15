import {
  DEFAULT_PAYOUT_DEFAULTS,
  DEFAULT_REIMBURSEMENT_SETTINGS,
  parsePayoutDefaults,
  parseReimbursementSettings,
  type PayoutDefaults,
  type ReimbursementSettings,
} from '@/engine/fleets/settings';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { createSyncedSetting } from '@/lib/useSyncedSetting';

export const usePayoutDefaults = createSyncedSetting<PayoutDefaults>({
  key: 'sync.fleetPayoutDefaults',
  defaultValue: DEFAULT_PAYOUT_DEFAULTS,
  parse: parsePayoutDefaults,
});

export function useSavedPayoutDefaults(): PayoutDefaults {
  useHydratedStore(usePayoutDefaults);
  return usePayoutDefaults((state) => state.value);
}

export const useReimbursementSettings = createSyncedSetting<ReimbursementSettings>({
  key: 'sync.fleetReimbursement',
  defaultValue: DEFAULT_REIMBURSEMENT_SETTINGS,
  parse: parseReimbursementSettings,
});
