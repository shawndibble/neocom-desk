import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { StarMapModel } from '@/engine/starMap/model';
import type { StarMapProps } from './StarMap';
import { PublicStarMap } from './PublicStarMap';

const state = vi.hoisted(() => ({ characters: 0 as number | undefined, props: null as unknown }));

vi.mock('@/features/character/useCharacters', () => ({
  useCharacterCountOrLoading: () => state.characters,
}));
vi.mock('@/features/share/ShareShell', () => ({
  ShareShell: ({ children, notice }: { children: React.ReactNode; notice?: string }) => (
    <div>
      <p>{notice}</p>
      {children}
    </div>
  ),
}));
vi.mock('@/lib/useIsDesktop', () => ({ useIsDesktop: () => true }));
vi.mock('@/lib/useIsPhone', () => ({ useIsPhone: () => false }));
vi.mock('./MapSearch', () => ({ MapSearch: () => null }));
vi.mock('./MapLegend', () => ({ MapLegend: () => null }));
vi.mock('./panel/SystemPanel', () => ({ SystemSlideOver: () => null, SystemDrawer: () => null }));
vi.mock('./layers/useLayerFeed', () => ({
  useLayerFeed: () => ({ values: new Map(), fetchedAt: null, status: 'ready' }),
}));
vi.mock('./StarMap', () => ({
  StarMap: (props: StarMapProps) => {
    state.props = props;
    return <div data-testid="map" />;
  },
}));
const rens = { id: 7, name: 'Rens', regionId: 1 };
vi.mock('./useStarMapModel', () => ({
  useStarMapModel: () => ({
    status: 'ready',
    data: {
      byId: new Map([[7, rens]]),
      regions: [{ id: 1 }],
      regionName: () => 'Heimatar',
    } as unknown as StarMapModel,
  }),
}));
vi.mock('@/engine/starMap/regionLayout', () => ({ regionModel: (m: StarMapModel) => m }));

function Where() {
  const l = useLocation();
  return <p>{`${l.pathname}${l.search}`}</p>;
}

function open(search: string) {
  render(
    <MemoryRouter initialEntries={[`/share/map${search}`]}>
      <Routes>
        <Route path="/share/map" element={<PublicStarMap />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>
  );
}

const props = () => state.props as StarMapProps;

describe('PublicStarMap', () => {
  beforeEach(() => {
    state.characters = 0;
    state.props = null;
  });

  it('opens logged out on the linked system and layer, with nothing personal', () => {
    open('?colorBy=sov&system=7&follow=9');
    expect(screen.getByTestId('map')).toBeInTheDocument();
    expect(props().layer.id).toBe('sov');
    expect(props().selectedId).toBe(7);
    expect(props().hideMyLocation).toBe(true);
    expect(props().trip).toBeUndefined();
    expect(props().homeId).toBeUndefined();
    expect(props().systemMenu).toBeUndefined();
    expect(screen.getByText(/Log in for your own location/)).toBeInTheDocument();
  });

  it('opens a 3D link', () => {
    open('?view=3d');
    expect(props().view).toBe('3d');
  });

  it('falls back to the whole map for a bad system, region or layer', () => {
    open('?colorBy=nope&system=999&region=555');
    expect(props().selectedId).toBeNull();
    expect(props().layer.id).toBe('security');
    expect(props().model.regions).toEqual([{ id: 1 }]);
  });

  it('sends a signed-in pilot to the Travel map on the same state, without follow', () => {
    state.characters = 1;
    open('?colorBy=sov&system=7&follow=9');
    expect(screen.getByText('/travel/map?colorBy=sov&system=7')).toBeInTheDocument();
  });
});
