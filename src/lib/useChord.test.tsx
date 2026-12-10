import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useAltChord, useChord } from './useChord';

function Probe(props: { onChord: () => void; enabled?: boolean; shift?: boolean }) {
  useChord('s', props.onChord, { enabled: props.enabled, shift: props.shift });
  return <input aria-label="field" />;
}

function YieldingProbe(props: { onChord: () => void; enabled?: boolean }) {
  useChord('z', props.onChord, { enabled: props.enabled, yieldsToBrowser: true });
  return <input aria-label="field" />;
}

const ctrlZ = () =>
  new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, cancelable: true, bubbles: true });

describe('useChord yielding to the browser', () => {
  it('runs outside a text field and blocks the browser default', () => {
    const onChord = vi.fn();
    render(<YieldingProbe onChord={onChord} />);
    const event = ctrlZ();
    document.dispatchEvent(event);
    expect(onChord).toHaveBeenCalledOnce();
    expect(event.defaultPrevented).toBe(true);
  });

  it("leaves the chord to a text field, so the field's own undo still works", () => {
    const onChord = vi.fn();
    const { getByLabelText } = render(<YieldingProbe onChord={onChord} />);
    const event = ctrlZ();
    getByLabelText('field').dispatchEvent(event);
    expect(onChord).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it('leaves the chord to the browser while disabled', () => {
    const onChord = vi.fn();
    render(<YieldingProbe onChord={onChord} enabled={false} />);
    const event = ctrlZ();
    document.dispatchEvent(event);
    expect(onChord).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });
});

describe('useChord', () => {
  it('fires on Ctrl+S, from inside a text field, and blocks the browser default', async () => {
    const onChord = vi.fn();
    const user = userEvent.setup();
    const { getByLabelText } = render(<Probe onChord={onChord} />);
    await user.click(getByLabelText('field'));
    const event = new KeyboardEvent('keydown', {
      key: 's',
      ctrlKey: true,
      cancelable: true,
      bubbles: true,
    });
    getByLabelText('field').dispatchEvent(event);
    expect(onChord).toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(true);
  });

  it('still blocks the browser default when disabled, but does not run', () => {
    const onChord = vi.fn();
    render(<Probe onChord={onChord} enabled={false} />);
    const event = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, cancelable: true });
    document.dispatchEvent(event);
    expect(onChord).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(true);
  });

  it('does not run over an open modal', () => {
    const onChord = vi.fn();
    render(<Probe onChord={onChord} />);
    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    document.body.append(dialog);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true }));
    dialog.remove();
    expect(onChord).not.toHaveBeenCalled();
  });

  it('keeps Ctrl+S and Ctrl+Shift+S apart', () => {
    const plain = vi.fn();
    const shifted = vi.fn();
    function Both() {
      useChord('s', plain);
      useChord('s', shifted, { shift: true });
      return null;
    }
    render(<Both />);
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'S', ctrlKey: true, shiftKey: true })
    );
    expect(shifted).toHaveBeenCalledTimes(1);
    expect(plain).not.toHaveBeenCalled();
  });
});

describe('useAltChord', () => {
  function AltProbe(props: { onChord: () => void; enabled?: boolean }) {
    useAltChord('KeyJ', props.onChord, props.enabled);
    return <input aria-label="field" />;
  }
  const press = (init: KeyboardEventInit) =>
    new KeyboardEvent('keydown', { code: 'KeyJ', altKey: true, cancelable: true, ...init });

  it('fires on Alt+J by physical key (Option+J types ∆), even from a field', () => {
    const onChord = vi.fn();
    render(<AltProbe onChord={onChord} />);
    const event = press({ key: '∆' });
    document.dispatchEvent(event);
    expect(onChord).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it('ignores Alt+Shift+J, Ctrl+Alt+J and a held key', () => {
    const onChord = vi.fn();
    render(<AltProbe onChord={onChord} />);
    document.dispatchEvent(press({ shiftKey: true }));
    document.dispatchEvent(press({ ctrlKey: true }));
    document.dispatchEvent(press({ repeat: true }));
    expect(onChord).not.toHaveBeenCalled();
  });

  it('does nothing and leaves the key alone when disabled', () => {
    const onChord = vi.fn();
    render(<AltProbe onChord={onChord} enabled={false} />);
    const event = press({});
    document.dispatchEvent(event);
    expect(onChord).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });
});

describe('useAltChord over a modal', () => {
  it('leaves the key alone while a dialog is open', () => {
    const onChord = vi.fn();
    function Probe() {
      useAltChord('KeyJ', onChord);
      return null;
    }
    render(<Probe />);
    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    document.body.append(dialog);
    const event = new KeyboardEvent('keydown', { code: 'KeyJ', altKey: true, cancelable: true });
    document.dispatchEvent(event);
    dialog.remove();
    expect(onChord).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });
});
