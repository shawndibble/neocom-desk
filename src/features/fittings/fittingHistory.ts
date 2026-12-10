export interface FitHistoryMark {
  session: string;
  depth: number;
}

export type FitHistoryWrite = 'open' | 'step' | 'amend';

export type FitHistoryNavigation = 'POP' | 'PUSH' | 'REPLACE';

export interface FitHistoryStep {
  delta: -1 | 1;
  from: string;
}

const STATE_KEY = 'fitHistory';

export function readFitHistoryMark(state: unknown): FitHistoryMark | null {
  if (typeof state !== 'object' || state === null) return null;
  const mark = (state as Record<string, unknown>)[STATE_KEY];
  if (typeof mark !== 'object' || mark === null) return null;
  const { session, depth } = mark as Record<string, unknown>;
  if (typeof session !== 'string' || session === '') return null;
  if (typeof depth !== 'number' || !Number.isInteger(depth) || depth < 0) return null;
  return { session, depth };
}

export function withFitHistoryMark(state: unknown, mark: FitHistoryMark): Record<string, unknown> {
  const base = typeof state === 'object' && state !== null ? state : {};
  return { ...base, [STATE_KEY]: mark };
}

export function markForWrite(
  current: FitHistoryMark | null,
  write: FitHistoryWrite,
  newSession: string
): FitHistoryMark {
  if (write === 'open' || current === null) return { session: newSession, depth: 0 };
  return write === 'step' ? { session: current.session, depth: current.depth + 1 } : current;
}

export function resolveFitHistoryTip(
  tip: FitHistoryMark | null,
  mark: FitHistoryMark | null,
  navigationType: FitHistoryNavigation
): FitHistoryMark | null {
  return navigationType === 'PUSH' ? mark : tip;
}

export function fitHistoryAvailability(
  mark: FitHistoryMark | null,
  tip: FitHistoryMark | null
): { canUndo: boolean; canRedo: boolean } {
  if (mark === null) return { canUndo: false, canRedo: false };
  return {
    canUndo: mark.depth > 0,
    canRedo: tip !== null && tip.session === mark.session && mark.depth < tip.depth,
  };
}

export function continuesFitStep(
  step: FitHistoryStep | null,
  landed: {
    navigationType: FitHistoryNavigation;
    shareCode: string | null;
    canUndo: boolean;
    canRedo: boolean;
  }
): boolean {
  if (step === null || landed.navigationType !== 'POP' || landed.shareCode !== step.from)
    return false;
  return step.delta < 0 ? landed.canUndo : landed.canRedo;
}
