import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckboxSelect, FilterBar, FilterField, SearchInput } from '@/components/ui';
import type { FleetRole } from '@/engine/fleets/types';
import { toggleInSet } from '@/lib/sets';

export const FILTERS_FROM_ROWS = 20;

interface RosterFilter {
  readonly roles: ReadonlySet<string>;
}

const NO_ROLES: RosterFilter = { roles: new Set() };

export function useRosterFilter<T>(
  rows: readonly T[],
  nameOf: (row: T) => string,
  roleOf: (row: T) => FleetRole | null
) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<RosterFilter>(NO_ROLES);
  const searchable = rows.length >= FILTERS_FROM_ROWS;
  const needle = searchable ? query.trim().toLowerCase() : '';
  const roles = [...new Set(rows.flatMap((row) => roleOf(row) ?? []))];
  const shown = !searchable
    ? rows
    : rows.filter(
        (row) =>
          nameOf(row).toLowerCase().includes(needle) &&
          (filter.roles.size === 0 || filter.roles.has(roleOf(row) ?? ''))
      );
  const roleName = (role: string) => t(`fleets.op.role.${role}`);
  const bar = (trailing: ReactNode) =>
    searchable ? (
      <div className="px-3 py-2">
        <FilterBar
          value={filter}
          onChange={setFilter}
          resultCount={shown.length}
          trailing={trailing}
          search={
            <SearchInput
              aria-label={t('fleets.signups.search')}
              placeholder={t('fleets.signups.search')}
              className="min-w-0 flex-1"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          }
          active={
            filter.roles.size === 0
              ? []
              : [
                  {
                    label: t('fleets.signups.role'),
                    value: [...filter.roles].map(roleName).join(', '),
                    clear: () => NO_ROLES,
                  },
                ]
          }
        >
          {(draft, setDraft) => (
            <FilterField label={t('fleets.signups.role')}>
              <CheckboxSelect
                label={t('fleets.signups.role')}
                noneLabel={t('fleets.signups.anyRole')}
                options={roles.map((role) => ({ value: role, label: roleName(role) }))}
                selected={draft.roles}
                onToggle={(role) => setDraft({ roles: toggleInSet(draft.roles, role) })}
              />
            </FilterField>
          )}
        </FilterBar>
      </div>
    ) : null;
  return { shown, bar, searchable };
}
