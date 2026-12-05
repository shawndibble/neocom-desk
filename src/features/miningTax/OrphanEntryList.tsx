import type { ReactNode } from 'react';
import type { MiningTaxAssignmentRecord } from '@/db';
import { cx } from '@/lib/cx';
import { formatIsk } from '@/lib/isk';
import { systemLabel } from './names';
import { byDate } from './orphanedPayees';

export interface OrphanEntryNames {
  systemNames: ReadonlyMap<number, string>;
  characterNames: ReadonlyMap<number, string>;
}

export function OrphanEntryLine({
  entry,
  names,
  dim = false,
  lead,
}: {
  entry: MiningTaxAssignmentRecord;
  names: OrphanEntryNames;
  dim?: boolean;
  lead?: ReactNode;
}) {
  const place = [systemLabel(names.systemNames, entry.solarSystemId), entry.label]
    .filter(Boolean)
    .join(' · ');
  return (
    <>
      {lead}
      <span className="w-20 shrink-0 tabular-nums">{entry.date}</span>
      <span className="min-w-0 flex-1 truncate">{place}</span>
      <span className="min-w-0 max-w-40 shrink truncate text-text-dim">
        {names.characterNames.get(entry.characterId) ?? `#${String(entry.characterId)}`}
      </span>
      <span className={cx('shrink-0 text-right tabular-nums', dim && 'text-text-dim')}>
        {formatIsk(entry.taxOwed)} ISK
      </span>
    </>
  );
}

export function OrphanEntryList({
  entries,
  names,
  label,
}: {
  entries: readonly MiningTaxAssignmentRecord[];
  names: OrphanEntryNames;
  label: string;
}) {
  return (
    <ul aria-label={label} className="max-h-40 space-y-0.5 overflow-y-auto pr-1">
      {byDate(entries).map((a) => (
        <li key={a.id} className="flex items-center gap-2 text-text">
          <OrphanEntryLine entry={a} names={names} />
        </li>
      ))}
    </ul>
  );
}
