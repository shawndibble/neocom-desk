import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import FactionModal from './FactionModal';

const load = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));

vi.mock('./useNpcInfo', () => ({ useFactionFacts: () => load.current }));
vi.mock('./NpcInfoView', () => ({ default: () => <div>npc view</div> }));

describe('FactionModal', () => {
  beforeEach(() => {
    load.current = { status: 'loading', data: undefined, retry: vi.fn() };
  });

  it('shows a spinner while loading', () => {
    render(<FactionModal id={1} onClose={() => {}} />);
    expect(screen.getByRole('status', { name: 'Loading faction' })).toBeInTheDocument();
  });

  it('offers Retry when the load failed', () => {
    const retry = vi.fn();
    load.current = { status: 'failed', data: undefined, retry };
    render(<FactionModal id={1} onClose={() => {}} />);
    screen.getByRole('button', { name: /try again|retry/i }).click();
    expect(retry).toHaveBeenCalled();
  });

  it('shows an empty state for an unknown faction', () => {
    load.current = { status: 'ready', data: null, retry: vi.fn() };
    render(<FactionModal id={599999} onClose={() => {}} />);
    expect(screen.getByText("Can't find this faction")).toBeInTheDocument();
    expect(screen.queryByText('npc view')).toBeNull();
  });
});
