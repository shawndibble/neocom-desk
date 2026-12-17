import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@/i18n';
import type { SrpSettings } from '../srpTypes';

const load = vi.hoisted(() => ({
  calls: 0,
  next: (): Promise<unknown> => Promise.resolve(null),
}));
vi.mock('./srpCostPreviewLoad', () => ({
  loadCostPreviewLosses: () => {
    load.calls += 1;
    return load.next();
  },
}));

import { SrpCostPreviewPanel } from './SrpCostPreviewPanel';

const settings: SrpSettings = {
  corporationId: 98,
  enabled: true,
  killmailPct: 50,
  appraisalPct: null,
  hullRules: [],
  windowDays: 30,
  requireFleetOrFc: false,
  createdBy: 7,
  createdAt: 1,
  ownerCharacterId: 7,
  updatedAt: 1,
  updatedBy: 7,
};

describe('SrpCostPreviewPanel', () => {
  beforeEach(() => {
    load.calls = 0;
  });

  it('shows the three policies with losses covered', async () => {
    load.next = () =>
      Promise.resolve({
        partial: false,
        losses: [
          { hullTypeId: 1, classId: 25, value: 100e6 },
          { hullTypeId: 2, classId: 25, value: 40e6 },
        ],
      });
    render(<SrpCostPreviewPanel settings={settings} fits={[]} />);
    expect(await screen.findByText('Current settings')).toBeInTheDocument();
    expect(screen.getByText('Every ship at the Killmail percent')).toBeInTheDocument();
    expect(screen.getByText(/Doctrine hulls only/)).toBeInTheDocument();
    expect(screen.getAllByText('2/2').length).toBe(2);
  });

  it('shows one total at 30 days and the saving against covering every ship', async () => {
    load.next = () =>
      Promise.resolve({
        partial: false,
        losses: [
          { hullTypeId: 1, classId: 25, value: 100e6 },
          { hullTypeId: 2, classId: 25, value: 40e6 },
        ],
      });
    render(
      <SrpCostPreviewPanel
        settings={{ ...settings, hullRules: [{ scope: 'hull', id: 2, kind: 'not-covered' }] }}
        fits={[]}
      />
    );
    await screen.findByText('Current settings');
    expect(screen.queryByText('Per month')).not.toBeInTheDocument();
    expect(screen.getByText(/cost 20M ISK a month less/)).toBeInTheDocument();
  });

  it('follows edited settings without reading losses again', async () => {
    load.next = () =>
      Promise.resolve({
        partial: false,
        losses: [{ hullTypeId: 1, classId: 25, value: 100e6 }],
      });
    const { rerender } = render(<SrpCostPreviewPanel settings={settings} fits={[]} />);
    await screen.findByText('Current settings');
    expect(screen.getAllByText('1/1').length).toBe(2);
    rerender(
      <SrpCostPreviewPanel
        settings={{ ...settings, hullRules: [{ scope: 'hull', id: 1, kind: 'not-covered' }] }}
        fits={[]}
      />
    );
    expect(screen.getAllByText('0/1').length).toBe(2);
    expect(load.calls).toBe(1);
  });

  it('says so when there are no losses', async () => {
    load.next = () => Promise.resolve({ partial: false, losses: [] });
    render(<SrpCostPreviewPanel settings={settings} fits={[]} />);
    expect(await screen.findByText('No ship losses in this window.')).toBeInTheDocument();
  });

  it('says so when zKillboard fails', async () => {
    load.next = () => Promise.reject(new Error('x'));
    render(<SrpCostPreviewPanel settings={settings} fits={[]} />);
    expect(
      await screen.findByText("Couldn't read corp losses from zKillboard")
    ).toBeInTheDocument();
  });
});
