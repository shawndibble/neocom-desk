// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useAppearanceFold } from './useAppearanceFold';

afterEach(() => localStorage.clear());

describe('useAppearanceFold', () => {
  it('starts open, folds, and remembers each section on its own', () => {
    const background = renderHook(() => useAppearanceFold('background'));
    expect(background.result.current.folded).toBe(false);
    act(() => background.result.current.toggle());
    expect(background.result.current.folded).toBe(true);
    expect(renderHook(() => useAppearanceFold('background')).result.current.folded).toBe(true);
    expect(renderHook(() => useAppearanceFold('skin')).result.current.folded).toBe(false);
  });

  it('opens again and forgets the fold', () => {
    const skin = renderHook(() => useAppearanceFold('skin'));
    act(() => skin.result.current.toggle());
    act(() => skin.result.current.toggle());
    expect(skin.result.current.folded).toBe(false);
    expect(localStorage.getItem('shipAppearance.folded.skin')).toBeNull();
  });
});
