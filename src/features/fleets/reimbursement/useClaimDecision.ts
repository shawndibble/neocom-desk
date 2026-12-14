import { useState } from 'react';
import {
  REIMBURSEMENT_LIMITS,
  needsDoctrine,
  suggestLossAmount,
  type LossClaim,
  type LossDecision,
  type LossSuggestion,
} from '@/engine/fleets/reimbursement';
import type { FleetOp } from '@/engine/fleets/types';
import { maskIsk, parseIskAmount } from '@/lib/isk';
import { useClaimDoctrine, type ClaimDoctrine } from './useClaimDoctrine';

const suggestedIsk = (suggestion: LossSuggestion | null) =>
  suggestion?.kind === 'amount' ? suggestion.isk : null;

export interface ClaimDecision {
  suggestion: LossSuggestion | null;
  doctrine: ClaimDoctrine;
  amount: string;
  setAmount: (amount: string) => void;
  ready: boolean;
  deciding: boolean;
  editing: boolean;
  edit: () => void;
  cancel: () => void;
  approve: () => void;
  reject: (reason: string) => void;
  setPaid: (paid: boolean) => void;
}

export function useClaimDecision(
  op: FleetOp,
  claim: LossClaim,
  decide: (decision: LossDecision) => void,
  open: boolean
): ClaimDecision {
  const terms = op.reimbursement;
  const [typed, setTyped] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const undecided = claim.state === 'pending' || editing;
  const doctrine = useClaimDoctrine(
    op.fits,
    claim,
    open || (undecided && !!terms && needsDoctrine(terms, claim))
  );
  const suggestion = terms ? suggestLossAmount(terms, claim, doctrine.onDoctrine) : null;
  const prefill = claim.amountIsk ?? suggestedIsk(suggestion);
  const amount = typed ?? (prefill === null ? '' : maskIsk(prefill));
  const isk = Math.floor(parseIskAmount(amount) ?? 0);
  const ready = isk >= 1 && isk <= REIMBURSEMENT_LIMITS.isk;
  const settle = (decision: LossDecision) => {
    setEditing(false);
    setTyped(null);
    decide(decision);
  };
  return {
    suggestion,
    doctrine,
    amount,
    setAmount: setTyped,
    ready,
    deciding: undecided,
    editing,
    edit: () => setEditing(true),
    cancel: () => {
      setEditing(false);
      setTyped(null);
    },
    approve: () => {
      if (ready) settle({ kind: 'approve', amountIsk: isk });
    },
    reject: (reason) => settle({ kind: 'reject', reason }),
    setPaid: (paid) => settle({ kind: 'paid', paid }),
  };
}
