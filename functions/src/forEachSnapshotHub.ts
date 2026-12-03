import { SNAPSHOT_HUBS } from './marketOpenPrices.js';

export type SnapshotHubEntry = (typeof SNAPSHOT_HUBS)[number];

export async function forEachSnapshotHub(
  label: string,
  run: (hub: SnapshotHubEntry) => Promise<void>
): Promise<void> {
  const failures: string[] = [];
  for (const hub of SNAPSHOT_HUBS) {
    try {
      await run(hub);
    } catch (error) {
      failures.push(`${hub.id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (failures.length > 0) {
    throw new Error(`${label}: ${failures.length} hubs failed: ${failures.join('; ')}`);
  }
}
