import type { PreviewLoss } from '@/engine/srpCostPreview';
import { DAY_MS } from '@/lib/age';
import { loadTypes } from '@/sde/loadSde';
import { readCorpLosses, syncCorpLosses } from './corpLossStore';

export interface CostPreviewLosses {
  losses: PreviewLoss[];
  partial: boolean;
}

export async function loadCostPreviewLosses(
  corporationId: number,
  windowDays: number
): Promise<CostPreviewLosses> {
  const { partial } = await syncCorpLosses(corporationId);
  const [rows, types] = await Promise.all([
    readCorpLosses(corporationId, Date.now() - windowDays * DAY_MS),
    loadTypes(),
  ]);
  return {
    partial,
    losses: rows.map((r) => ({
      hullTypeId: r.hullTypeId,
      classId: types[String(r.hullTypeId)]?.groupID ?? 0,
      value: r.value,
    })),
  };
}
