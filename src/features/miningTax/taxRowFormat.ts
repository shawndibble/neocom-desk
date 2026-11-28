import { allMembers, formatDateRange, type DisplayRow } from './groupRows';

export function dateRangeOf(dr: DisplayRow): string[] {
  const members = allMembers(dr);
  return (members.length > 0 ? members.map((m) => m.row.entry.date) : [dr.row.entry.date]).sort();
}

export function dateLabel(dr: DisplayRow): string {
  return formatDateRange(dateRangeOf(dr));
}

export function shortDateLabel(dr: DisplayRow): string {
  const dates = dateRangeOf(dr);
  const first = dates[0];
  const last = dates.at(-1);
  if (!first || !last || first === last) return first ?? dr.row.entry.date;
  return first.slice(0, 4) === last.slice(0, 4)
    ? `${first} – ${last.slice(5)}`
    : formatDateRange(dates);
}

export function taxOwedOf(dr: DisplayRow): number {
  return allMembers(dr).reduce((sum, m) => sum + m.assignment.taxOwed, 0);
}

const SETTLED_STATUSES: ReadonlySet<DisplayRow['status']> = new Set([
  'paid',
  'dismissed',
  'tracked',
]);

export function taxOwedTone(dr: DisplayRow): string | undefined {
  if (dr.corp?.kind === 'row' && dr.corp.view.state === 'conflict') return 'text-text-dim';
  if (dr.status === 'outstanding') return taxOwedOf(dr) > 0 ? 'text-isk-neg' : 'text-text-dim';
  return SETTLED_STATUSES.has(dr.status) ? 'font-normal' : undefined;
}

export function oreTypeIdsOf(dr: DisplayRow): number[] {
  const lines = dr.assignment
    ? allMembers(dr).flatMap((m) => m.assignment.oreLines)
    : dr.row.unassignedOreLines;
  return [...new Set(lines.map((line) => line.typeId))];
}
