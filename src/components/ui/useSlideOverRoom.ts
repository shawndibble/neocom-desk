import { useRef, useState } from 'react';
import { useObservedMeasure } from '@/lib/useObservedMeasure';
import { slideOverOverlapPx } from './slideOverRoom';

export function useSlideOverRoom<T extends HTMLElement = HTMLDivElement>(open: boolean) {
  const ref = useRef<T>(null);
  const [room, setRoom] = useState(0);
  useObservedMeasure(
    () => {
      const element = ref.current;
      if (!element || !open) return null;
      const main = element.closest('main');
      return main ? [element, main, document.documentElement] : [element, document.documentElement];
    },
    () => {
      const element = ref.current;
      if (!element) return;
      const remPx = parseFloat(getComputedStyle(document.documentElement).fontSize);
      setRoom(slideOverOverlapPx(element.getBoundingClientRect().right, window.innerWidth, remPx));
    },
    [open],
    { layout: true }
  );
  return [ref, open && room > 0 ? { paddingRight: room } : undefined] as const;
}
