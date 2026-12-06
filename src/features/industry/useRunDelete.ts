import { useState } from 'react';
import { markProductionRunDeleted } from '@/sync';

export function useRunDelete() {
  const [deleting, setDeleting] = useState<{ characterId: number; runId: string } | null>(null);

  async function deleteRun() {
    if (deleting === null) return;
    await markProductionRunDeleted(deleting.characterId, deleting.runId);
    setDeleting(null);
  }

  return {
    deletingRunId: deleting?.runId ?? null,
    confirmDeleteRun: (characterId: number, runId: string) => setDeleting({ characterId, runId }),
    cancelDeleteRun: () => setDeleting(null),
    deleteRun,
  };
}
