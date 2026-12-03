import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import '@/i18n';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import { useSystemNotes } from '@/features/travel/systemNotes';
import { layerById } from '../layers/registry';
import type { LayerData } from '../layers/types';
import type { MapTrip } from '../starMapContext';
import SystemNoteSection from './systemNoteSection';

const TAMA = 30002813;
const system = { id: TAMA, name: 'Tama', security: 0.3 } as MapSystem;
const props = {
  system,
  model: {} as StarMapModel,
  layer: layerById('security'),
  data: { values: new Map(), fetchedAt: null, status: 'ready' } as LayerData<unknown>,
  trip: {} as MapTrip,
};

describe('System note panel section', () => {
  beforeEach(async () => {
    await useSystemNotes.getState().hydrate();
    await useSystemNotes.getState().setValue({});
  });

  it('shows only Add note without a note, and saves one to the shared store', async () => {
    const user = userEvent.setup();
    render(<SystemNoteSection {...props} />);
    expect(screen.queryByText(/^Updated /)).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Add note' }));
    await user.type(screen.getByRole('textbox'), 'gate camp seen');
    await user.click(document.body);

    await waitFor(() => expect(useSystemNotes.getState().value[TAMA]?.text).toBe('gate camp seen'));
    expect(screen.getByText('gate camp seen')).toBeInTheDocument();
    expect(screen.getByText(/^Updated /)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit note' })).toBeInTheDocument();
  });

  it('edits an existing note, and clearing it deletes the note', async () => {
    const user = userEvent.setup();
    await useSystemNotes.getState().setValue({ [TAMA]: { text: 'old', updatedAt: 1 } });
    render(<SystemNoteSection {...props} />);
    expect(screen.getByText('old')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Edit note' }));
    expect(screen.getByRole('textbox')).toHaveValue('old');
    await user.clear(screen.getByRole('textbox'));
    await user.click(document.body);

    await waitFor(() => expect(useSystemNotes.getState().value).toEqual({}));
    expect(screen.getByRole('button', { name: 'Add note' })).toBeInTheDocument();
  });

  it('shows a note written elsewhere, such as on Route Safety, while open', async () => {
    render(<SystemNoteSection {...props} />);
    await act(() =>
      useSystemNotes
        .getState()
        .setValue({ [TAMA]: { text: 'camp on the Kedama gate', updatedAt: 1 } })
    );
    expect(screen.getByText('camp on the Kedama gate')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit note' })).toBeInTheDocument();
  });
});
