import { describe, it, expect, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { db } from '@/db';
import { useCharacterFilterPicks } from './characterFilterPicks';
import { useDefaultCharacterFilter } from './defaultCharacterFilter';
import { useMailScope } from './mailScopePref';
import { useMailScopeSwitch } from './useMailScopeSwitch';

function wrapper({ children }: { children: ReactNode }) {
  return createElement(MemoryRouter, { initialEntries: ['/'] }, children);
}

async function render() {
  await db.characters.bulkPut([
    { characterId: 1, name: 'One', ownerHash: 'a', addedAt: 1 },
    { characterId: 2, name: 'Two', ownerHash: 'b', addedAt: 2 },
  ]);
  const hook = renderHook(() => useMailScopeSwitch(), { wrapper });
  await waitFor(() => expect(hook.result.current.scopeHydrated).toBe(true));
  await waitFor(() => expect(hook.result.current.offered).toBe(true));
  return hook;
}

describe('mail scope seeding', () => {
  beforeEach(async () => {
    await db.settings.clear();
    await db.characters.clear();
    useCharacterFilterPicks.setState({ value: {}, hydrated: false });
    useDefaultCharacterFilter.setState({ value: 'current', hydrated: false });
    useMailScope.setState({ value: null, hydrated: false });
  });

  it('opens on the Settings default when never chosen', async () => {
    await db.settings.put({ key: 'sync.defaultCharacterFilter', value: 'all' });
    const { result } = await render();
    expect(result.current.scope).toBe('all');
  });

  it('keeps an existing stored mail scope', async () => {
    await db.settings.put({ key: 'mailScope', value: 'current' });
    await db.settings.put({ key: 'sync.defaultCharacterFilter', value: 'all' });
    const { result } = await render();
    expect(result.current.scope).toBe('current');
  });

  it('persists a change as the shared pick', async () => {
    const { result } = await render();
    act(() => result.current.changeScope('all'));
    await waitFor(() => expect(useCharacterFilterPicks.getState().value.mail).toBe('all'));
  });
});
