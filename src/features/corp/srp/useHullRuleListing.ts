import { useState } from 'react';
import { toggleInSet } from '@/lib/sets';
import type { HullCatalogState } from './useHullCatalog';

export function useHullRuleListing(hulls: HullCatalogState) {
  const [added, setAdded] = useState<number[]>([]);
  const [keptClasses, setKeptClasses] = useState<number[]>([]);
  const [expanded, setExpanded] = useState<ReadonlySet<number>>(new Set());

  return {
    added,
    keptClasses,
    expanded,
    onToggle: (classId: number) => setExpanded((prev) => toggleInSet(prev, classId)),
    onAdd: (hullId: number) => {
      setAdded((prev) => (prev.includes(hullId) ? prev : [...prev, hullId]));
      const classId = hulls.catalog?.hull(hullId)?.classId;
      if (classId !== undefined) setExpanded((prev) => new Set(prev).add(classId));
    },
    onKeepClass: (classId: number) =>
      setKeptClasses((prev) => (prev.includes(classId) ? prev : [...prev, classId])),
    reset: () => {
      setAdded([]);
      setKeptClasses([]);
      setExpanded(new Set());
    },
  };
}
