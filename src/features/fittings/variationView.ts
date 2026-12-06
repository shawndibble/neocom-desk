import { useMemo, useReducer, useState } from 'react';
import { MAX_PICKED, MIN_COMPARE } from '@/engine/fittings/variationTable';

export interface VariationView {
  hidden: ReadonlySet<number>;
  picked: readonly number[];
  comparing: boolean;
}

export type VariationViewAction =
  | { type: 'pick'; typeId: number }
  | { type: 'hide'; typeId: number }
  | { type: 'keepPicked'; allTypeIds: readonly number[] }
  | { type: 'showAll' }
  | { type: 'compare' }
  | { type: 'back' }
  | { type: 'reset' };

export const INITIAL_VIEW: VariationView = { hidden: new Set(), picked: [], comparing: false };

export function variationViewReducer(
  view: VariationView,
  action: VariationViewAction
): VariationView {
  switch (action.type) {
    case 'pick': {
      if (view.picked.includes(action.typeId)) {
        const picked = view.picked.filter((id) => id !== action.typeId);
        return { ...view, picked, comparing: view.comparing && picked.length >= MIN_COMPARE };
      }
      if (view.picked.length >= MAX_PICKED) return view;
      return { ...view, picked: [...view.picked, action.typeId] };
    }
    case 'hide':
      return {
        ...view,
        hidden: new Set(view.hidden).add(action.typeId),
        picked: view.picked.filter((id) => id !== action.typeId),
      };
    case 'keepPicked':
      return {
        ...view,
        hidden: new Set(action.allTypeIds.filter((id) => !view.picked.includes(id))),
      };
    case 'showAll':
      return { ...view, hidden: new Set() };
    case 'compare':
      return view.picked.length >= MIN_COMPARE ? { ...view, comparing: true } : view;
    case 'back':
      return { ...view, comparing: false };
    case 'reset':
      return INITIAL_VIEW;
  }
}

export function useVariationView(resetKey: string) {
  const [view, dispatch] = useReducer(variationViewReducer, INITIAL_VIEW);
  const [seenKey, setSeenKey] = useState(resetKey);
  if (seenKey !== resetKey) {
    setSeenKey(resetKey);
    dispatch({ type: 'reset' });
  }
  return useMemo(() => ({ view, dispatch }), [view]);
}
