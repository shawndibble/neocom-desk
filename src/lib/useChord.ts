import { useEffect, useRef } from 'react';
import { isAltChord, isApplePlatform, isModChord, isTypingTarget } from './shortcuts';

export function useChord(
  key: string,
  onChord: () => void,
  options: { shift?: boolean; enabled?: boolean; yieldsToBrowser?: boolean } = {}
): void {
  const latest = useRef(onChord);
  useEffect(() => {
    latest.current = onChord;
  });
  const { shift = false, enabled = true, yieldsToBrowser = false } = options;
  useEffect(() => {
    const apple = isApplePlatform();
    function onKeyDown(event: KeyboardEvent) {
      if (!isModChord(event, apple, key, { shift })) return;
      const blocked = !enabled || document.querySelector('dialog[open]') !== null;
      if (yieldsToBrowser && (blocked || isTypingTarget(event.target))) return;
      event.preventDefault();
      if (blocked) return;
      latest.current();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [key, shift, enabled, yieldsToBrowser]);
}

export function useAltChord(code: string, onChord: () => void, enabled = true): void {
  const latest = useRef(onChord);
  useEffect(() => {
    latest.current = onChord;
  });
  useEffect(() => {
    if (!enabled) return;
    function onKeyDown(event: KeyboardEvent) {
      if (!isAltChord(event, code) || event.repeat) return;
      if (document.querySelector('dialog[open]')) return;
      event.preventDefault();
      latest.current();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [code, enabled]);
}
