import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { SystemNote, SystemNoteAnchor } from './SystemNote';
import { useSystemNotes } from './systemNotes';
import '@/i18n';
import { DEFAULT_TIME_FORMAT, useTimeFormat } from '@/lib/timeFormat';
import { formatDateOnly } from '@/lib/timestamp';

function Row() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <SystemNote systemId={30002813} name="Tama" />
      <SystemNoteAnchor systemId={30002813} name="Tama" open={open} onOpenChange={setOpen}>
        <button type="button" onClick={() => setOpen(true)}>
          More
        </button>
      </SystemNoteAnchor>
    </>
  );
}

describe('SystemNote', () => {
  beforeEach(async () => {
    await useSystemNotes.getState().hydrate();
    await useSystemNotes.getState().setValue({});
  });

  it('saves a note opened from the row menu on blur, then shows the indicator', async () => {
    const user = userEvent.setup();
    render(<Row />);
    expect(screen.queryByRole('button', { name: /Open your note/ })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'More' }));
    await user.type(screen.getByRole('textbox'), 'gate camp seen');
    await user.click(document.body);

    await waitFor(() =>
      expect(useSystemNotes.getState().value[30002813]?.text).toBe('gate camp seen')
    );
    expect(screen.getByRole('button', { name: 'Open your note on Tama' })).toBeInTheDocument();
  });

  it('opens an existing note by click, with its updated date, as literal text', async () => {
    const user = userEvent.setup();
    await useSystemNotes
      .getState()
      .setValue({ 30002813: { text: '<b>x</b> safe spot', updatedAt: Date.UTC(2026, 0, 5) } });
    render(<Row />);

    await user.click(screen.getByRole('button', { name: 'Open your note on Tama' }));

    expect(screen.getByRole('textbox')).toHaveValue('<b>x</b> safe spot');
    expect(screen.getByText(/^Updated /)).toBeInTheDocument();
    expect(document.querySelector('b')).toBeNull();
  });

  it('deletes the note when the text is cleared', async () => {
    const user = userEvent.setup();
    await useSystemNotes.getState().setValue({ 30002813: { text: 'old', updatedAt: 1 } });
    render(<Row />);

    await user.click(screen.getByRole('button', { name: 'Open your note on Tama' }));
    await user.clear(screen.getByRole('textbox'));
    await user.click(document.body);

    await waitFor(() => expect(useSystemNotes.getState().value).toEqual({}));
  });

  it('caps the text at 500 characters', async () => {
    const user = userEvent.setup();
    render(<Row />);
    await user.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getByRole('textbox')).toHaveAttribute('maxlength', '500');
  });

  describe('updated date follows the Time format setting', () => {
    const NEAR_MIDNIGHT = Date.UTC(2026, 2, 10, 23, 30);
    const zone = process.env.TZ;
    afterEach(() => {
      process.env.TZ = zone;
      useTimeFormat.setState({ value: DEFAULT_TIME_FORMAT, hydrated: true });
    });

    it.each(['local', 'eve'] as const)('shows the %s day', async (format) => {
      process.env.TZ = 'Pacific/Auckland';
      useTimeFormat.setState({ value: format, hydrated: true });
      const user = userEvent.setup();
      await useSystemNotes
        .getState()
        .setValue({ 30002813: { text: 'x', updatedAt: NEAR_MIDNIGHT } });
      render(<Row />);
      await user.click(screen.getByRole('button', { name: 'Open your note on Tama' }));
      const expected = formatDateOnly(
        new Date(NEAR_MIDNIGHT),
        format === 'eve' ? 'UTC' : undefined
      );
      expect(screen.getByText(`Updated ${expected}`)).toBeInTheDocument();
      expect(formatDateOnly(new Date(NEAR_MIDNIGHT), 'UTC')).not.toBe(
        formatDateOnly(new Date(NEAR_MIDNIGHT))
      );
    });
  });

  it('tints the indicator with the note color and saves a color picked in the editor', async () => {
    const user = userEvent.setup();
    await useSystemNotes
      .getState()
      .setValue({ 30002813: { text: 'camp', updatedAt: 1, color: 'teal' } });
    render(<Row />);
    const open = screen.getByRole('button', { name: 'Open your note on Tama' });
    expect(open).toHaveClass('text-kind-planet-extraction');

    await user.click(open);
    expect(screen.getByRole('radio', { name: 'Teal' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Pink' }));
    await waitFor(() => expect(useSystemNotes.getState().value[30002813]?.color).toBe('pink'));
    expect(useSystemNotes.getState().value[30002813]?.updatedAt).toBe(1);

    await user.click(screen.getByRole('radio', { name: 'No color' }));
    await waitFor(() => expect(useSystemNotes.getState().value[30002813]?.color).toBeUndefined());
  });

  it('keeps a color picked before the first words are typed', async () => {
    const user = userEvent.setup();
    render(<Row />);
    await user.click(screen.getByRole('button', { name: 'More' }));
    await user.click(screen.getByRole('radio', { name: 'Gold' }));
    await user.type(screen.getByRole('textbox'), 'hi');
    await user.click(document.body);
    await waitFor(() =>
      expect(useSystemNotes.getState().value[30002813]).toMatchObject({ text: 'hi', color: 'gold' })
    );
  });
});
