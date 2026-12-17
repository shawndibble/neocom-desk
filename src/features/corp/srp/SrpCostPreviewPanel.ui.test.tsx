import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@/i18n';
import { previewSrpCost } from '@/engine/srpCostPreview';
import type { SrpSettings } from '../srpTypes';

const load = vi.hoisted(() => vi.fn());
vi.mock('./srpCostPreviewLoad', () => ({ loadCostPreview: load }));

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
  it('shows the three policies with losses covered', async () => {
    const preview = previewSrpCost(
      [
        { hullTypeId: 1, classId: 25, value: 100e6 },
        { hullTypeId: 2, classId: 25, value: 40e6 },
      ],
      { settings, doctrineHullIds: new Set([2]), windowDays: 30 }
    );
    load.mockResolvedValue({ preview, partial: false });
    render(<SrpCostPreviewPanel settings={settings} fits={[]} />);
    expect(await screen.findByText('Current settings')).toBeInTheDocument();
    expect(screen.getByText('Every ship at the Killmail percent')).toBeInTheDocument();
    expect(screen.getByText('Doctrine hulls only')).toBeInTheDocument();
    expect(screen.getAllByText('2 of 2').length).toBe(2);
  });

  it('says so when zKillboard fails', async () => {
    load.mockRejectedValue(new Error('x'));
    render(<SrpCostPreviewPanel settings={settings} fits={[]} />);
    expect(
      await screen.findByText("Couldn't read corp losses from zKillboard")
    ).toBeInTheDocument();
  });
});
