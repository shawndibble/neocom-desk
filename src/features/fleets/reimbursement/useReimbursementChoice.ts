import { useState } from 'react';
import { chosenTerms, saveRuleSet } from '@/engine/fleets/settings';
import type { FleetOp } from '@/engine/fleets/types';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useReimbursementSettings } from '../fleetSettings';

export function useReimbursementChoice(op: FleetOp | undefined) {
  const held = useReimbursementSettings((state) => state.value);
  const setHeld = useReimbursementSettings((state) => state.setValue);
  const hydrated = useHydratedStore(useReimbursementSettings);
  const own = op?.reimbursement ?? null;
  const [picked, setPicked] = useState<string | null>(null);
  const value = picked ?? (op ? (own ? 'keep' : 'none') : (held.lastId ?? 'none'));
  return {
    held,
    own,
    value,
    hydrated,
    pick: setPicked,
    terms: () => (hydrated ? chosenTerms(held, value, own) : own),
    remember: async () => {
      if (!hydrated || value === 'keep') return;
      const lastId = value === 'none' ? null : value;
      if (lastId !== held.lastId) await setHeld({ ...held, lastId });
    },
    add: async (set: Parameters<typeof saveRuleSet>[1]) => {
      setPicked(set.id);
      await setHeld(saveRuleSet(held, set));
    },
  };
}
