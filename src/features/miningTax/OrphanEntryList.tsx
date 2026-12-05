import type { MiningTaxAssignmentRecord } from '@/db';
import { DividedList } from '@/components/ui/DividedList';
import { formatIsk } from '@/lib/isk';
import { labelWithoutSystem } from './assignmentLabel';
import { systemLabel } from './names';
import { byDate } from './orphanedPayees';

export interface OrphanEntryNames {
  systemNames: ReadonlyMap<number, string>;
  characterNames: ReadonlyMap<number, string>;
}

export function OrphanEntryLine({
  entry,
  names,
}: {
  entry: MiningTaxAssignmentRecord;
  names: OrphanEntryNames;
}) {
  const system = systemLabel(names.systemNames, entry.solarSystemId);
  const place = entry.label ? `${system} · ${labelWithoutSystem(entry.label, system)}` : system;
  return (
    <>
      <span className="w-20 shrink-0 tabular-nums">{entry.date}</span>
      <span className="min-w-0 flex-1 truncate">{place}</span>
      <span className="min-w-0 max-w-40 shrink truncate text-text-dim">
        {names.characterNames.get(entry.characterId) ?? `#${String(entry.characterId)}`}
      </span>
      <span className="shrink-0 text-right tabular-nums">{formatIsk(entry.taxOwed)} ISK</span>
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
    <DividedList as="ul" aria-label={label} className="max-h-40 overflow-y-auto">
      {byDate(entries).map((a) => (
        <li key={a.id} className="flex items-center gap-2 px-2 py-1 text-text">
          <OrphanEntryLine entry={a} names={names} />
        </li>
      ))}
    </DividedList>
  );
}
