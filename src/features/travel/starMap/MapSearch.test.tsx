import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { MapRegion, MapSystem, StarMapModel } from '@/engine/starMap/model';
import { MapSearch } from './MapSearch';

const FORGE = 10000002;
const DOMAIN = 10000043;
const JITA = 30000142;
const AMARR = 30002187;

const systems: MapSystem[] = [
  { id: JITA, name: 'Jita', security: 0.946, regionId: FORGE },
  { id: AMARR, name: 'Amarr', security: 1, regionId: DOMAIN },
].map((s) => ({ ...s, x: 0, y: 0, constellationId: 1 }));
const regions: MapRegion[] = [
  { id: FORGE, name: 'The Forge', x: 0, y: 0 },
  { id: DOMAIN, name: 'Domain', x: 0, y: 0 },
];
const regionNames = new Map(regions.map((r) => [r.id, r.name]));

const model = {
  systems,
  regions,
  regionName: (id: number) => regionNames.get(id) ?? '',
} as unknown as StarMapModel;

function setup() {
  const onPickSystem = vi.fn();
  const onPickRegion = vi.fn();
  render(<MapSearch model={model} onPickSystem={onPickSystem} onPickRegion={onPickRegion} />);
  return { onPickSystem, onPickRegion, input: screen.getByRole('combobox') };
}

describe('MapSearch', () => {
  it('picks a system by click, naming its region', async () => {
    const { onPickSystem, onPickRegion, input } = setup();
    await userEvent.type(input, 'jit');
    const option = screen.getByRole('option', { name: /Jita/ });
    expect(option).toHaveTextContent('The Forge');
    await userEvent.click(option);
    expect(onPickSystem).toHaveBeenCalledWith(JITA);
    expect(onPickRegion).not.toHaveBeenCalled();
    expect(input).toHaveValue('');
  });

  it('lists regions first and picks one with the keyboard', async () => {
    const { onPickSystem, onPickRegion, input } = setup();
    await userEvent.type(input, 'dom');
    expect(screen.getAllByRole('option')[0]).toHaveTextContent('DomainRegion');
    await userEvent.keyboard('{Enter}');
    expect(onPickRegion).toHaveBeenCalledWith(DOMAIN);
    expect(onPickSystem).not.toHaveBeenCalled();
  });

  it('says when nothing matches', async () => {
    const { input } = setup();
    await userEvent.type(input, 'zzz');
    expect(screen.getByText('No system or region matches.')).toBeInTheDocument();
  });
});
