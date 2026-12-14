import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { stubAnimate } from '@/test/animate';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { Modal } from './Modal';
import { SlideOver } from './SlideOver';

describe('SlideOver', () => {
  it('fades its body in when the record it shows changes', () => {
    const stub = stubAnimate();
    try {
      const { rerender } = render(
        <SlideOver open onClose={() => undefined} title="Contract" contentKey="1">
          <p>First</p>
        </SlideOver>
      );
      stub.animate.mockClear();
      rerender(
        <SlideOver open onClose={() => undefined} title="Contract" contentKey="2">
          <p>Second</p>
        </SlideOver>
      );
      expect(stub.animate).toHaveBeenCalledTimes(1);
      expect(stub.animate.mock.contexts[0]).toBe(screen.getByText('Second').parentElement);
      stub.animate.mockClear();
      rerender(
        <SlideOver open onClose={() => undefined} title="Contract" contentKey="2">
          <p>Second, updated</p>
        </SlideOver>
      );
      expect(stub.animate).not.toHaveBeenCalled();
    } finally {
      stub.restore();
    }
  });

  it('leaves the page behind live: an outside click neither closes it nor is blocked', () => {
    const onClose = vi.fn();
    const onPageClick = vi.fn();
    render(
      <>
        <button type="button" onClick={onPageClick}>
          Page control
        </button>
        <SlideOver open onClose={onClose} title="Add">
          <p>Panel body</p>
        </SlideOver>
      </>
    );
    expect(screen.getByRole('dialog', { name: 'Add' })).toBeTruthy();
    const page = screen.getByRole('button', { name: 'Page control' });
    fireEvent.pointerDown(page);
    fireEvent.click(page);
    expect(onPageClick).toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes on Escape and on its close button', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <SlideOver open onClose={onClose} title="Add">
        <p>Panel body</p>
      </SlideOver>
    );
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Add' })).toHaveFocus());
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('leaves an Escape to an open combobox inside it, to close its list', async () => {
    const onClose = vi.fn();
    const panel = (expanded: boolean) => (
      <SlideOver open onClose={onClose} title="Plan setup">
        <input role="combobox" aria-label="Build location" aria-expanded={expanded} />
      </SlideOver>
    );
    const { rerender } = render(panel(true));
    const input = await screen.findByRole('combobox', { name: 'Build location' });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    rerender(panel(false));
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('leaves an Escape to a Modal opened from inside it', async () => {
    const onClose = vi.fn();
    const panel = (modalOpen: boolean) => (
      <SlideOver open onClose={onClose} title="My sharing">
        <Modal open={modalOpen} onClose={() => {}} title="Add blueprints">
          <button type="button">Inside</button>
        </Modal>
      </SlideOver>
    );
    const { rerender } = render(panel(false));
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'My sharing' })).toHaveFocus());
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    onClose.mockClear();
    rerender(panel(true));
    fireEvent.keyDown(screen.getByRole('button', { name: 'Inside' }), { key: 'Escape' });
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('opened inside a Modal, renders in it and takes the first Escape', async () => {
    const closePanel = vi.fn();
    const closeModal = vi.fn();
    render(
      <Modal open onClose={closeModal} title="Ship">
        <SlideOver open onClose={closePanel} title="SKIN">
          <button type="button">Default</button>
        </SlideOver>
      </Modal>
    );
    const panel = await screen.findByRole('dialog', { name: 'SKIN' });
    expect(screen.getByRole('dialog', { name: 'Ship' }).contains(panel)).toBe(true);
    await waitFor(() => expect(panel).toHaveFocus());
    fireEvent.keyDown(panel, { key: 'Escape' });
    expect(closePanel).toHaveBeenCalledTimes(1);
    expect(closeModal).not.toHaveBeenCalled();
  });

  it('inside a Modal, leaves an Escape to a second Modal on top', async () => {
    const closePanel = vi.fn();
    render(
      <Modal open onClose={() => {}} title="Ship">
        <SlideOver open onClose={closePanel} title="SKIN">
          <Modal open onClose={() => {}} title="Confirm">
            <button type="button">Sure</button>
          </Modal>
        </SlideOver>
      </Modal>
    );
    await screen.findByRole('dialog', { name: 'SKIN' });
    fireEvent.keyDown(screen.getByRole('button', { name: 'Sure' }), { key: 'Escape' });
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(closePanel).not.toHaveBeenCalled();
  });
});

describe('SlideOver edge and history', () => {
  it('pads its edge by the safe-area inset', () => {
    render(
      <SlideOver open onClose={() => {}} title="Add">
        <p>Panel body</p>
      </SlideOver>
    );
    expect(screen.getByRole('dialog', { name: 'Add' }).className).toContain(
      'pb-[env(safe-area-inset-bottom)]'
    );
  });

  it('closes on Back', async () => {
    const onClose = vi.fn();
    render(
      <SlideOver open onClose={onClose} title="Add">
        <p>Panel body</p>
      </SlideOver>
    );
    act(() => window.history.back());
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });
});

describe('SlideOver focus', () => {
  function Harness() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Open panel
        </button>
        <SlideOver open={open} onClose={() => setOpen(false)} title="Panel">
          <p>Body</p>
        </SlideOver>
      </>
    );
  }

  it('returns focus to the opener on Escape and on the close button', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Open panel' });
    opener.focus();
    await user.keyboard('{Enter}');
    await screen.findByRole('dialog', { name: 'Panel' });
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveFocus());
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(opener).toHaveFocus();

    await user.keyboard('{Enter}');
    await user.click(await screen.findByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(opener).toHaveFocus();
  });

  it('opens without focusing Close, so no tooltip eats the first Escape', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    screen.getByRole('button', { name: 'Open panel' }).focus();
    await user.keyboard('{Enter}');
    await screen.findByRole('dialog', { name: 'Panel' });
    expect(screen.getByRole('button', { name: 'Close' })).not.toHaveFocus();
    expect(screen.queryByRole('tooltip')).toBeNull();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('hands focus to the fallback when what opened it is gone (the page under it changed)', async () => {
    const user = userEvent.setup();
    function Gone() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <button type="button" id="fallback">
            Fallback
          </button>
          <SlideOver
            open={open}
            onClose={() => setOpen(false)}
            title="Panel"
            returnFocusFallback={() => document.getElementById('fallback')}
          >
            <p>Body</p>
          </SlideOver>
        </>
      );
    }
    render(<Gone />);
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveFocus());
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Fallback' })).toHaveFocus());
  });
});
