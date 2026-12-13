import { useState } from 'react';
import { SearchInput } from '@/components/ui';
import type { MockDoctrineFit } from './fleetOpsFixtures';

const SEARCH_FROM_FITS = 8;

export function useFitSearch(fits: readonly MockDoctrineFit[]) {
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const shown = fits.filter((fit) =>
    `${fit.hull} ${fit.name} ${fit.role}`.toLowerCase().includes(needle)
  );
  const search =
    fits.length > SEARCH_FROM_FITS ? (
      <SearchInput
        aria-label="Search fits"
        placeholder="Ship, fit name or role"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
    ) : null;
  return { shown, search };
}
