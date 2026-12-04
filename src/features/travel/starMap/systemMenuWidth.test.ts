import { describe, expect, it } from 'vitest';
import { menuAnchorX, SYSTEM_MENU_PX } from './systemMenuWidth';

describe('menuAnchorX', () => {
  it('keeps the point when the menu fits on either side', () => {
    expect(menuAnchorX(100, 1280, 8)).toBe(100);
    expect(menuAnchorX(1250, 1280, 8)).toBe(1250);
  });

  it('moves the point left so the menu fits a phone it would overflow on both sides', () => {
    expect(menuAnchorX(189, 390, 8)).toBe(390 - SYSTEM_MENU_PX - 8);
  });

  it('never moves the point past the left padding', () => {
    expect(menuAnchorX(100, 200, 8)).toBe(8);
  });
});
