import { describe, it, expect } from 'vitest';
import { previewSrpCost, type PreviewLoss } from '@/engine/srpCostPreview';
import type { HullRule } from '@/features/corp/srpTypes';

const loss = (hullTypeId: number, value: number | null, classId = 25): PreviewLoss => ({
  hullTypeId,
  classId,
  value,
});
const settings = (killmailPct: number | null, hullRules: HullRule[] = []) => ({
  killmailPct,
  appraisalPct: null,
  hullRules,
});

describe('previewSrpCost', () => {
  it('skips pods and shuttles', () => {
    const r = previewSrpCost([loss(670, 1e6, 29), loss(11129, 1e6, 31), loss(1, 1e8)], {
      settings: settings(50),
      doctrineHullIds: new Set(),
      windowDays: 30,
    });
    expect(r.lossCount).toBe(1);
  });

  it('prices every ship at the Killmail percent', () => {
    const r = previewSrpCost([loss(1, 100e6), loss(2, 50e6)], {
      settings: settings(50),
      doctrineHullIds: new Set(),
      windowDays: 30,
    });
    expect(r.everyShip).toEqual({ isk: 75e6, covered: 2, officer: 0 });
  });

  it('prices doctrine hulls only with the current chain', () => {
    const r = previewSrpCost([loss(1, 100e6), loss(2, 50e6)], {
      settings: settings(50),
      doctrineHullIds: new Set([2]),
      windowDays: 30,
    });
    expect(r.doctrineOnly).toEqual({ isk: 25e6, covered: 1, officer: 0 });
  });

  it('matches the ticket example', () => {
    const rules: HullRule[] = [
      { scope: 'hull', id: 621, kind: 'pay-fixed', iskAmount: 25e6 },
      { scope: 'hull', id: 650, kind: 'not-covered' },
    ];
    const losses = [
      loss(621, 30e6),
      loss(621, 31e6),
      loss(621, 32e6),
      loss(650, 10e6),
      loss(650, 11e6),
      loss(670, 1e5, 29),
    ];
    const r = previewSrpCost(losses, {
      settings: settings(100, rules),
      doctrineHullIds: new Set([621]),
      windowDays: 30,
    });
    expect(r.current).toEqual({ isk: 75e6, covered: 3, officer: 0 });
    expect(r.everyShip?.isk).toBe(114e6);
    expect(r.doctrineOnly.isk).toBe(75e6);
  });

  it('leaves rookie ships out', () => {
    const r = previewSrpCost([loss(1, 1e6, 237), loss(2, 1e6)], {
      settings: settings(50),
      doctrineHullIds: new Set(),
      windowDays: 30,
    });
    expect(r.lossCount).toBe(1);
  });

  it('applies current rules: not covered refused, fixed ISK paid, officer counted apart', () => {
    const rules: HullRule[] = [
      { scope: 'hull', id: 1, kind: 'not-covered' },
      { scope: 'hull', id: 2, kind: 'pay-fixed', iskAmount: 10e6 },
      { scope: 'hull', id: 3, kind: 'officer-decides' },
    ];
    const r = previewSrpCost([loss(1, 100e6), loss(2, 50e6), loss(3, 80e6), loss(4, 40e6)], {
      settings: settings(50, rules),
      doctrineHullIds: new Set(),
      windowDays: 30,
    });
    expect(r.current).toEqual({ isk: 30e6, covered: 2, officer: 1 });
  });

  it('scales a 90 day window to a month', () => {
    const r = previewSrpCost([loss(1, 90e6)], {
      settings: settings(100),
      doctrineHullIds: new Set(),
      windowDays: 90,
    });
    expect(r.everyShip?.isk).toBe(90e6);
    expect(r.perMonth(90e6)).toBe(30e6);
  });

  it('has no percent scenarios without a Killmail percent', () => {
    const r = previewSrpCost([loss(1, 100e6)], {
      settings: settings(null),
      doctrineHullIds: new Set(),
      windowDays: 30,
    });
    expect(r.everyShip).toBeNull();
  });
});
