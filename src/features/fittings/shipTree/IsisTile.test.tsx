import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import '@/i18n';
import { IsisTile } from './IsisTile';
import { MERLIN, SHIP_TREE } from './__fixtures__/shipTreeFixture';

const MERLIN_HULL = SHIP_TREE.ships.find((s) => s.typeID === MERLIN)!;
const RENDER = `https://images.evetech.net/types/${MERLIN}/render?size=128`;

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
    const img = tileImage({ ...MERLIN_HULL, silhouette: 'cf3_t1.0badf00d' });
    expect(img.getAttribute('src')).toMatch(/\/images\/ship-tree\/hull\/cf3_t1\.0badf00d\.png$/);
    expect(img.classList.contains('render')).toBe(false);
  });

  it('falls back to the image server render for a hull with no silhouette', () => {
    const img = tileImage({ ...MERLIN_HULL, silhouette: undefined });
    expect(img.getAttribute('src')).toBe(RENDER);
    expect(img.classList.contains('render')).toBe(true);
  });

  it('switches to the render when the silhouette fails to load', () => {
    const img = tileImage({ ...MERLIN_HULL, silhouette: 'cf3_t1.0badf00d' });
    fireEvent.error(img);
    expect(img.getAttribute('src')).toBe(RENDER);
    expect(img.classList.contains('render')).toBe(true);
  });
});
