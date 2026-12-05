import { useCallback, useEffect, useRef } from 'react';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadItemKind } from '@/sde/itemKind';

export function useOnSkillType(typeId: number | null, onSkill: (typeId: number) => void): void {
  const load = useCallback(() => loadItemKind(typeId ?? 0), [typeId]);
  const { data: kind } = useKeyedLoad(typeId === null ? null : String(typeId), load);
  const latest = useRef(onSkill);
  useEffect(() => {
    latest.current = onSkill;
  });
  useEffect(() => {
    if (kind === 'skill' && typeId !== null) latest.current(typeId);
  }, [kind, typeId]);
}
