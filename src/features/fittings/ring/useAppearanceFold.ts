import { useState } from 'react';
import { readLocal, removeLocal, writeLocal } from '@/lib/safeLocalStorage';

export type AppearanceSection = 'background' | 'skin';

const foldKey = (section: AppearanceSection) => `shipAppearance.folded.${section}`;

export function useAppearanceFold(section: AppearanceSection) {
  const [folded, setFolded] = useState(() => readLocal(foldKey(section)) === '1');
  const toggle = () => {
    const next = !folded;
    setFolded(next);
    if (next) writeLocal(foldKey(section), '1');
    else removeLocal(foldKey(section));
  };
  return { folded, toggle };
}
