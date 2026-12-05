import type { ClosedDayPlan } from '@/engine/corpTaxBook/closedDayFix';
import type { BookRowView } from '@/engine/corpTaxBook/personal';
import type { DisplayRow } from '../groupRows';
import { closedConflictFor } from './closedConflicts';
import { answeredByMember, isoDay } from './memberFlag';
import { dayHideKey } from './resolve/targets';

export interface ConflictDay {
  view: BookRowView;
  plan?: ClosedDayPlan;
}

export interface ConflictSummary {
  days: number;
  amount: number;
  first: DisplayRow;
  firstCorpName: string;
  firstResolvesOn: string;
  waiting: number;
  closed: number;
  review: ConflictDay[];
  reviewStart: number;
  sameWay: ConflictDay[];
}

const inClosedConflict = (closed: readonly ClosedDayPlan[], view: BookRowView) =>
  (view.state === 'billed' || view.state === 'paid') &&
  closedConflictFor(closed, view) !== undefined;

const dayKey = (view: BookRowView) => `${view.characterId}:${view.date}:${view.solarSystemId}`;

export function summarizeConflicts(
  rows: readonly DisplayRow[],
  notPaying: ReadonlySet<string> = new Set(),
  closed: readonly ClosedDayPlan[] = []
): ConflictSummary | null {
  const conflicts = rows
    .flatMap((dr) =>
      dr.corp?.kind === 'row' &&
      (dr.corp.view.state === 'conflict' || inClosedConflict(closed, dr.corp.view)) &&
      !notPaying.has(dayHideKey(dr.corp.view))
        ? [{ dr, corp: dr.corp }]
        : []
    )
    .sort(
      (a, b) =>
        Number(!a.corp.view.resolvesAt) - Number(!b.corp.view.resolvesAt) ||
        (a.corp.view.resolvesAt ?? '').localeCompare(b.corp.view.resolvesAt ?? '')
    );
  const head = conflicts.find((c) => !answeredByMember(c.corp.view)) ?? conflicts[0];
  if (!head) return null;
  const byDay = new Map<string, boolean>();
  for (const c of conflicts) {
    const key = dayKey(c.corp.view);
    byDay.set(key, (byDay.get(key) ?? true) && answeredByMember(c.corp.view));
  }
  const seen = new Set<string>();
  const review: ConflictDay[] = [];
  for (const { corp } of conflicts) {
    const key = dayHideKey(corp.view);
    if (seen.has(key)) continue;
    seen.add(key);
    const plan = closedConflictFor(closed, corp.view);
    review.push(plan ? { view: corp.view, plan } : { view: corp.view });
  }
  return {
    days: byDay.size,
    waiting: [...byDay.values()].filter(Boolean).length,
    amount: conflicts.reduce((sum, c) => sum + c.corp.view.billed, 0),
    first: head.dr,
    firstCorpName: head.corp.corpName,
    firstResolvesOn: isoDay(head.corp.view.resolvesAt),
    closed: new Set(
      conflicts
        .filter((c) => closedConflictFor(closed, c.corp.view) !== undefined)
        .map((c) => dayKey(c.corp.view))
    ).size,
    review,
    reviewStart: Math.max(
      0,
      review.findIndex((d) => dayHideKey(d.view) === dayHideKey(head.corp.view))
    ),
    sameWay: review.filter(
      (d) => !d.plan && d.view.state === 'conflict' && !answeredByMember(d.view)
    ),
  };
}

export function conflictSiblings(rows: readonly BookRowView[], view: BookRowView): BookRowView[] {
  const key = dayKey(view);
  return rows.filter((r) => r.state === 'conflict' && r.id !== view.id && dayKey(r) === key);
}
