import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import '@/i18n';
import { IsisTile } from './IsisTile';
import { MERLIN, SHIP_TREE } from './__fixtures__/shipTreeFixture';

const MERLIN_HULL = SHIP_TREE.ships.find((s) => s.typeID === MERLIN)!;

function tileImage(ship = MERLIN_HULL) {
  const { container } = render(
    <IsisTile
      ship={ship}
      status={undefined}
      selected={false}
      showName={false}
      onSelect={vi.fn()}
      onHover={vi.fn()}
    />
  );
  return container.querySelector('img')!;
}

describe('IsisTile', () => {
  it('draws the in-game silhouette baked for the hull', () => {
    const img = tileImage({ ...MERLIN_HULL, silhouette: 'cf3_t1' });
    expect(img.getAttribute('src')).toMatch(/\/images\/ship-tree\/hull\/cf3_t1\.png$/);
    expect(img.classList.contains('silhouette')).toBe(true);
  });

  it('falls back to the image server render for a hull with no silhouette', () => {
    const img = tileImage({ ...MERLIN_HULL, silhouette: undefined });
    expect(img.getAttribute('src')).toBe(
      `https://images.evetech.net/types/${MERLIN}/render?size=128`
    );
    expect(img.classList.contains('silhouette')).toBe(false);
  });
});
