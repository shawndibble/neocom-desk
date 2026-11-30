import { useRef, useState } from 'react';
import { useObservedMeasure } from './useObservedMeasure';

export function useElementWidth<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useObservedMeasure(
    () => (ref.current ? [ref.current] : null),
    () => setWidth(ref.current?.getBoundingClientRect().width ?? 0),
    [],
    { layout: true }
  );
  return [ref, width] as const;
}
