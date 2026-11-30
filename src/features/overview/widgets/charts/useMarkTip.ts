import { useEffect, useEffectEvent, useState, type PointerEvent, type RefObject } from 'react';

export function useTipDismiss(
  live: boolean,
  close: () => void,
  inside?: RefObject<HTMLElement | null>
) {
  const onDismiss = useEffectEvent((event: Event) => {
    if (event.type === 'pointerdown' && inside?.current?.contains(event.target as Node)) return;
    close();
  });
  useEffect(() => {
    if (!live) return;
    const dismiss = (event: Event) => onDismiss(event);
    document.addEventListener('pointerdown', dismiss, true);
    window.addEventListener('scroll', dismiss, true);
    return () => {
      document.removeEventListener('pointerdown', dismiss, true);
      window.removeEventListener('scroll', dismiss, true);
    };
  }, [live]);
}

export function useMarkTip() {
  const [active, setActive] = useState<string | null>(null);
  const close = () => setActive(null);
  useTipDismiss(active !== null, close);
  const bind = (key: string) => ({
    'data-tip-mark': key,
    onPointerEnter: () => setActive(key),
    onPointerDown: () => setActive(key),
    onPointerLeave: (event: PointerEvent) => {
      if (event.pointerType !== 'touch') setActive((current) => (current === key ? null : current));
    },
  });
  return { active, bind, close };
}
