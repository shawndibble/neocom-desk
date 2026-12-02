import { render, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { StarMapModel } from '@/engine/starMap/model';
import securityLayer from './layers/securityLayer';
import { StarMap } from './StarMap';
import { renderFrame } from './starMapRender';

vi.mock('./starMapRender', () => ({
  prepareLayer: () => ({}),
  mapView: () => ({}),
  renderFrame: vi.fn(() => 'exact'),
}));
vi.mock('./overlays/registry', () => ({ MAP_OVERLAYS: [] }));

const model = {
  size: 100,
  systems: [{ id: 1, name: 'Tama', x: 50, y: 50, security: 0.3, regionId: 1, constellationId: 1 }],
  byId: new Map([[1, { id: 1, name: 'Tama', x: 50, y: 50 }]]),
} as unknown as StarMapModel;

describe('StarMap', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  });
  afterEach(() => vi.restoreAllMocks());

  it('draws under StrictMode, whose effect replay cancels the first frame', async () => {
    const { container } = render(
      <StrictMode>
        <StarMap
          model={model}
          layer={securityLayer}
          data={{ values: new Map(), fetchedAt: null, status: 'ready' }}
          selectedId={null}
          onSelect={() => {}}
        />
      </StrictMode>
    );
    await waitFor(() => expect(renderFrame).toHaveBeenCalled());
    expect(container.querySelector('[role="application"]')).toHaveAttribute('data-zoom');
  });
});
