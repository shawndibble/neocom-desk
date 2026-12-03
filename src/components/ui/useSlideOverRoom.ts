import { useRef, useState, useSyncExternalStore } from 'react';
import { rootFontScale } from '@/lib/fontScale';
import { useObservedMeasure } from '@/lib/useObservedMeasure';
import { slideOverOverlapPx } from './slideOverRoom';

const RIGHT_PANEL = '[data-slide-over=right]';

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.body, { childList: true });
  return () => observer.disconnect();
}

function rightPanelOpen() {
  return document.querySelector(RIGHT_PANEL) !== null;
}

export function useSlideOverRoom<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T>(null);
  const open = useSyncExternalStore(subscribe, rightPanelOpen, () => false);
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
      setRoom(
        slideOverOverlapPx(
          element.getBoundingClientRect().right,
          document.documentElement.clientWidth,
          16 * rootFontScale()
        )
      );
    },
    [open],
    { layout: true }
  );
  return [ref, open && room > 0 ? { paddingRight: room } : undefined] as const;
}
