import {
  useEffect,
  useEffectEvent,
  useState,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { MarkTip } from './MarkTip';
import type { TipContext } from './tipContent';
import type { ChartTip } from './types';

export type TipBuild = (context: TipContext) => ChartTip;

export interface MarkTipBind {
  'data-tip-mark': string;
  onPointerEnter: (event: PointerEvent<Element>) => void;
  onPointerDown: (event: PointerEvent<Element>) => void;
  onPointerLeave: (event: PointerEvent<Element>) => void;
}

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

interface Active {
  key: string;
  target: Element;
  build: TipBuild;
}

export function useMarkTip(): {
  bind: (key: string, build: TipBuild, options?: { touch?: boolean }) => MarkTipBind;
  tip: ReactNode;
} {
  const [active, setActive] = useState<Active | null>(null);
  const close = () => setActive(null);
  useTipDismiss(active !== null, close);
  const bind = (key: string, build: TipBuild, { touch = true } = {}): MarkTipBind => {
    const show = (event: PointerEvent<Element>) => {
      if (touch || event.pointerType !== 'touch') {
        setActive({ key, target: event.currentTarget, build });
      }
    };
    return {
      'data-tip-mark': key,
      onPointerEnter: show,
      onPointerDown: show,
      onPointerLeave: (event) => {
        if (event.pointerType !== 'touch') {
          setActive((current) => (current?.key === key ? null : current));
        }
      },
    };
  };
  const tip = active && <MarkTip target={active.target} build={active.build} onClose={close} />;
  return { bind, tip };
}
