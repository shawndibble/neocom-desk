import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import '@/i18n';
import { TooltipProvider } from '@/components/ui';
import type { DockPlace } from '@/engine/route/docks';
import { DockCountMark, DockMark } from './DockMark';

const station: DockPlace = { kind: 'station', id: 1, name: 'Amarr VIII', systemId: 30002187 };
const seen: DockPlace = {
  kind: 'structure',
  id: 2,
  name: 'Home Fortizar',
  systemId: 30002187,
  typeId: 35833,
  source: 'seen',
};

function renderMark(ui: React.ReactElement) {
  return render(<TooltipProvider>{ui}</TooltipProvider>);
}

describe('DockMark', () => {
  it('names the first dock and counts the rest', () => {
    renderMark(<DockMark docks={[station, seen]} jumpLanding={false} />);
    expect(screen.getByRole('img', { name: 'Dock: Amarr VIII and 1 more' })).toBeTruthy();
  });

  it('says a structure was last seen dockable', () => {
    renderMark(<DockMark docks={[seen]} jumpLanding={false} />);
    expect(
      screen.getByRole('img', { name: 'Dock: Home Fortizar (last seen dockable)' })
    ).toBeTruthy();
  });

  it('marks a jump landing with no dock, but leaves a gate system with none unmarked', () => {
    const { container, unmount } = renderMark(<DockMark docks={[]} jumpLanding={false} />);
    expect(container.querySelector('[role="img"]')).toBeNull();
    unmount();
    renderMark(<DockMark docks={[]} jumpLanding />);
    expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/^No known dock/);
  });

  it('draws nothing while the docks are still loading', () => {
    const { container } = renderMark(<DockMark docks={null} jumpLanding />);
    expect(container.querySelector('[role="img"]')).toBeNull();
  });
});

describe('DockCountMark', () => {
  it('counts the docks a folded stretch hides, and hides itself at zero', () => {
    const { container, unmount } = renderMark(<DockCountMark count={0} />);
    expect(container.querySelector('[role="img"]')).toBeNull();
    unmount();
    renderMark(<DockCountMark count={2} />);
    expect(screen.getByRole('img', { name: '2 systems in this stretch have a dock' })).toBeTruthy();
  });
});
