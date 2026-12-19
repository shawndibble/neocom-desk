import { useCallback, useMemo, useState } from 'react';

export type EditId = number | string;

export interface EditedCell {
  editing: EditId | null;
  seed: string | undefined;
  edit: (id: EditId | null, seed?: string) => void;
  settle: (id: EditId) => () => void;
  refocusing: (id: EditId) => boolean;
  clearRefocus: () => void;
}

export function useEditedCell(): EditedCell {
  const [editing, setEditing] = useState<EditId | null>(null);
  const [seed, setSeed] = useState<string | undefined>(undefined);
  const [refocus, setRefocus] = useState<EditId | null>(null);
  const clearRefocus = useCallback(() => setRefocus(null), []);
  const edit = useCallback((id: EditId | null, nextSeed?: string) => {
    setSeed(nextSeed);
    setEditing(id);
  }, []);
  return useMemo(
    () => ({
      editing,
      seed,
      edit,
      settle: (id: EditId) => () => {
        edit(null);
        setRefocus(id);
      },
      refocusing: (id: EditId) => refocus === id,
      clearRefocus,
    }),
    [editing, seed, edit, refocus, clearRefocus]
  );
}
