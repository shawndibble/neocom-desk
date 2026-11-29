import { useCallback, useMemo, useState, type ReactNode } from 'react';
import {
  PageHeaderSlotContext,
  PageHeaderTitleSlotContext,
  type PageHeaderSlot,
} from './pageHeaderSlot';

function useSlotStack(): PageHeaderSlot {
  const [stack, setStack] = useState<readonly HTMLElement[]>([]);
  const register = useCallback((el: HTMLElement) => setStack((s) => [...s, el]), []);
  const unregister = useCallback(
    (el: HTMLElement) => setStack((s) => s.filter((x) => x !== el)),
    []
  );
  return useMemo(
    () => ({ element: stack.at(-1) ?? null, register, unregister }),
    [stack, register, unregister]
  );
}

export function PageHeaderSlotProvider({ children }: { children: ReactNode }) {
  const actions = useSlotStack();
  const title = useSlotStack();
  return (
    <PageHeaderSlotContext.Provider value={actions}>
      <PageHeaderTitleSlotContext.Provider value={title}>
        {children}
      </PageHeaderTitleSlotContext.Provider>
    </PageHeaderSlotContext.Provider>
  );
}
