import { useState, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { OverviewRefreshContext } from './refreshContext';
import { WidgetDataProvider } from './WidgetDataProvider';
import { useKindViews } from './useWidgetView';

const chunk = vi.hoisted(() => ({ loads: 0 }));

vi.mock('./overviewBuilders', async () => {
  chunk.loads += 1;
  if (chunk.loads === 1) throw new TypeError('Failed to fetch dynamically imported module');
  const { blank } = await import('./builderKit');
  const real = () => ({
    ...blank(null, {
      loading: false,
      needsPermission: false,
      error: false,
      hasData: true,
      isEmpty: false,
    }),
    summary: 'real',
  });
  const { KIND_SHAPES } = await import('./kindShapes');
  return { OVERVIEW_BUILDERS: Object.fromEntries(Object.keys(KIND_SHAPES).map((k) => [k, real])) };
});

describe('the Overview builders chunk', () => {
  it('shows an error when its first load fails, and the Refresh epoch loads it again', async () => {
    let bump = () => undefined as void;
    function Wrapper({ children }: { children: ReactNode }) {
      const [epoch, setEpoch] = useState(0);
      bump = () => setEpoch((n) => n + 1);
      return (
        <OverviewRefreshContext.Provider value={{ epoch, refresh: bump }}>
          <WidgetDataProvider kinds={['lp']}>{children}</WidgetDataProvider>
        </OverviewRefreshContext.Provider>
      );
    }
    const hook = renderHook(() => useKindViews([{ kind: 'lp', scopeAll: false }]), {
      wrapper: Wrapper,
    });
    const view = () => [...hook.result.current.values()][0]!;
    await waitFor(() => expect(view().status.error).toBe(true));
    expect(chunk.loads).toBe(1);
    await act(async () => bump());
    await waitFor(() => expect(view().summary).toBe('real'));
    expect(chunk.loads).toBe(2);
    expect(view().status.error).toBe(false);
  });
});
