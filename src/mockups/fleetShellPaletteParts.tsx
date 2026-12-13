import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, SearchInput, eyebrowClassName } from '@/components/ui';
import { activeOptionClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { rankedSearch } from '@/lib/rankedSearch';
import { OPS, type MockOp } from './fleetOpsFixtures';
import { NewComponent } from './NewComponent';

interface Row {
  readonly id: string;
  readonly label: string;
  readonly sublabel?: string;
  readonly hint?: string;
  readonly keywords?: string;
}

interface Group {
  readonly id: string;
  readonly label: string;
  readonly isNew?: boolean;
  readonly rows: readonly Row[];
}

const PAGES: readonly Row[] = [
  { id: 'fleets', label: 'Fleets' },
  { id: 'fleets-stats', label: 'Fleets › Stats' },
  { id: 'calendar', label: 'Calendar' },
];

const COMMANDS: readonly Row[] = [
  { id: 'new-op', label: 'New fleet op' },
  {
    id: 'track',
    label: 'Start tracking my fleet',
    sublabel: 'Reads the fleet Aria Voss is boss of',
  },
];

const STATE_HINT: Record<MockOp['state'], string> = {
  live: 'Live',
  planned: 'Planned',
  done: 'Done',
  cancelled: 'Cancelled',
};

const STATE_ORDER: Record<MockOp['state'], number> = {
  live: 0,
  planned: 1,
  done: 2,
  cancelled: 3,
};

const OP_ROWS: readonly Row[] = OPS.filter((op) => op.state === 'live' || op.state === 'planned')
  .sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state])
  .map((op) => ({
    id: op.id,
    label: op.title,
    sublabel: `${op.startsAt} · ${op.audienceName}`,
    hint: STATE_HINT[op.state],
    keywords: 'fleet op',
  }));

function search(rows: readonly Row[], query: string): Row[] {
  return rankedSearch(rows, query, {
    primary: (row) => row.label,
    secondary: [(row) => row.keywords ?? ''],
    limit: 3,
  });
}

export function FleetPalette({ initialQuery }: { initialQuery: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState(initialQuery);
  const groups: Group[] = [
    { id: 'pages', label: t('commandPalette.groups.pages'), rows: search(PAGES, query) },
    { id: 'commands', label: t('commandPalette.groups.commands'), rows: search(COMMANDS, query) },
    { id: 'fleet-ops', label: 'Fleet ops', isNew: true, rows: search(OP_ROWS, query) },
  ].filter((group) => group.rows.length > 0);
  const first = groups[0]?.rows[0]?.id;

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title={t('commandPalette.title')}
      placement="top"
    >
      <div className="flex flex-col gap-2">
        <SearchInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('commandPalette.placeholder')}
          aria-label={t('commandPalette.inputLabel')}
        />
        <div role="listbox" aria-label={t('commandPalette.resultsLabel')} className="space-y-2">
          {groups.map((group) => {
            const body = (
              <div key={group.id} role="group" aria-label={group.label}>
                <div className={cx(eyebrowClassName, 'flex items-center gap-2 px-2 pb-1')}>
                  <span>{group.label}</span>
                  <span className="ml-auto tabular-nums">{group.rows.length}</span>
                </div>
                {group.rows.map((row) => (
                  <div
                    key={row.id}
                    role="option"
                    aria-selected={row.id === first}
                    className={cx(
                      'flex min-h-9 cursor-pointer items-center gap-2 rounded-xs px-2 py-1.5 text-sm',
                      row.id === first
                        ? `bg-panel-2 text-text ${activeOptionClassName}`
                        : cx('text-text-dim', rowInteractiveClassName)
                    )}
                  >
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate">{row.label}</span>
                      {row.sublabel && (
                        <span className="truncate text-xs text-text-dim">{row.sublabel}</span>
                      )}
                    </span>
                    {row.hint && <span className="shrink-0 text-xs text-text-dim">{row.hint}</span>}
                  </div>
                ))}
              </div>
            );
            return group.isNew ? (
              <NewComponent key={group.id} name="FleetOpsPaletteGroup">
                {body}
              </NewComponent>
            ) : (
              body
            );
          })}
        </div>
        <p className="hidden px-2 text-xs text-text-dim md:block">{t('commandPalette.keyHint')}</p>
      </div>
    </Modal>
  );
}
