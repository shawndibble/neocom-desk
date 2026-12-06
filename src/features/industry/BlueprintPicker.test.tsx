import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import type { BlueprintCatalog, BlueprintCatalogEntry } from './blueprintCatalog';
import { BlueprintPicker } from './BlueprintPicker';

vi.mock('./inventionSources', () => ({
  loadInventionSourceBlueprints: () => Promise.resolve(new Map([[7, 1]])),
}));

const entry = (blueprintTypeID: number, productName: string) =>
  ({
    blueprintTypeID,
    blueprint: { name: `${productName} Blueprint`, activity: 'manufacturing' },
    productTypeID: blueprintTypeID + 1,
    productName,
    productNameLower: productName.toLowerCase(),
  }) as unknown as BlueprintCatalogEntry;

const catalog = {
  entries: [
    entry(1, 'Rifter'),
    entry(3, 'Rifter Fleet Issue'),
    entry(5, 'Merlin'),
    entry(7, 'Wolf'),
  ],
} as unknown as BlueprintCatalog;

const searchbox = () => screen.getByRole('searchbox', { name: /add build plan/i });

describe('BlueprintPicker', () => {
  it('announces the result count; an empty query stays silent', async () => {
    const user = userEvent.setup();
    render(<BlueprintPicker catalog={catalog} onPick={() => {}} />);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    await user.type(searchbox(), 'Rifter');
    expect(await screen.findByText('2 blueprints found')).toBeInTheDocument();
    await user.clear(searchbox());
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('announces when nothing matches', async () => {
    const user = userEvent.setup();
    render(<BlueprintPicker catalog={catalog} onPick={() => {}} />);
    await user.type(searchbox(), 'zzz');
    expect(await screen.findByText('No blueprints found')).toBeInTheDocument();
  });

  it('keeps focus on the search box after a pick', async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    render(<BlueprintPicker catalog={catalog} onPick={onPick} />);
    await user.type(searchbox(), 'Merlin');
    await user.click(screen.getByRole('button', { name: /^Merlin/ }));
    expect(onPick).toHaveBeenCalledOnce();
    expect(searchbox()).toHaveFocus();
  });

  it('offers an Invention Plan for an inventable blueprint beside its Build Plan', async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    const onPickInvention = vi.fn();
    render(<BlueprintPicker catalog={catalog} onPick={onPick} onPickInvention={onPickInvention} />);
    await user.type(searchbox(), 'Wolf');
    await user.click(
      await screen.findByRole('button', { name: 'New Invention Plan: Wolf Blueprint copy' })
    );
    expect(onPickInvention).toHaveBeenCalledWith(expect.objectContaining({ blueprintTypeID: 7 }));
    expect(onPick).not.toHaveBeenCalled();
  });

  it('tags each result with its Industry Activity', async () => {
    const user = userEvent.setup();
    render(<BlueprintPicker catalog={catalog} onPick={() => {}} onPickInvention={() => {}} />);
    await user.type(searchbox(), 'Wolf');
    expect(await screen.findByText('Invention')).toBeInTheDocument();
    expect(screen.getByText('Manufacturing')).toBeInTheDocument();
  });

  it('offers no Invention Plan without a handler for one', async () => {
    const user = userEvent.setup();
    render(<BlueprintPicker catalog={catalog} onPick={() => {}} />);
    await user.type(searchbox(), 'Wolf');
    expect(await screen.findByText('1 blueprint found')).toBeInTheDocument();
    expect(screen.queryByText('Wolf Blueprint copy')).toBeNull();
  });
});
