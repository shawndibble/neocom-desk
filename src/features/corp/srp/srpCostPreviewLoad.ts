import { previewSrpCost, type CostPreview } from '@/engine/srpCostPreview';
import { DAY_MS } from '@/lib/age';
import { fetchCorpLosses } from '@/lib/zkillboard';
import { loadTypes } from '@/sde/loadSde';
import type { SrpSettings } from '../srpTypes';

export interface CostPreviewData {
  preview: CostPreview;
  partial: boolean;
}

export async function loadCostPreview(
  corporationId: number,
  windowDays: number,
  settings: Pick<SrpSettings, 'killmailPct' | 'appraisalPct' | 'hullRules'>,
  doctrineHullIds: ReadonlySet<number>
): Promise<CostPreviewData> {
  const read = await fetchCorpLosses(corporationId, Date.now() - windowDays * DAY_MS);
  if (!read.ok) throw new Error(`zkillboard corp losses: ${read.reason}`);
  const types = await loadTypes();
  const preview = previewSrpCost(
    read.losses.map((l) => ({
      hullTypeId: l.shipTypeId,
      classId: types[String(l.shipTypeId)]?.groupID ?? 0,
      value: l.value,
    })),
    { settings, doctrineHullIds, windowDays }
  );
  return { preview, partial: !read.reachesBack };
}
