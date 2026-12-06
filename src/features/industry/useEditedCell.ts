import { useCallback, useState } from 'react';

export interface EditedCell {
  editing: number | null;
  seed: string | undefined;
  edit: (id: number | null, seed?: string) => void;
  settle: (id: number) => () => void;
  refocusing: (id: number) => boolean;
  clearRefocus: () => void;
}

export function useEditedCell(): EditedCell {
  const [editing, setEditing] = useState<number | null>(null);
  const [seed, setSeed] = useState<string | undefined>(undefined);
  const [refocus, setRefocus] = useState<number | null>(null);
  const clearRefocus = useCallback(() => setRefocus(null), []);
  const edit = useCallback((id: number | null, nextSeed?: string) => {
    setSeed(nextSeed);
    setEditing(id);
  }, []);
  return {
    editing,
    seed,
    edit,
    settle: (id) => () => {
      edit(null);
      setRefocus(id);
    },
    refocusing: (id) => refocus === id,
    clearRefocus,
  };
}
