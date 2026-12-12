import { db, type MiningTaxAssignmentRecord } from '@/db';
import { scheduleSync } from '@/sync';
import { normalizeLabel } from './assignmentLabel';
import { autoAssignSlice } from './autoAssignSlice';
import type { PayeeRunningAccounts } from './payeeRunningAccounts';
import { loadPayeeRunningAccounts } from './paymentLinkStore';
import {
  isConnectionLive,
  parseSurveyConnections,
  planSurveyAutoAssign,
  planSurveyRelabels,
  type SurveyRelabel,
  updateSurveyConnection,
  type SurveyConnection,
} from '@/engine/miningTax/surveyConnection';
import type { MiningLedgerEntry } from '@/engine/miningTax/types';
import { createSyncedSetting } from '@/lib/useSyncedSetting';
import { loadAllCharacterLedgers } from './ledger';
import { readCompressedOre } from './oreForm';
import { groupPayees, payeeForCharacter, type PayeeGroup } from './payeeGroups';
import { reconcileAssignments } from './reconcile';
import { putAssignments } from './storedAssignments';
import { loadManualMoonOreTypeIds } from './typeOverrides';
import { loadMoonOreTypeIds, loadTypes } from '@/sde/loadSde';

export const SYNCED_SURVEY_CONNECTIONS_KEY = 'sync.miningTaxSurveyConnections';

export const useSurveyConnections = createSyncedSetting<SurveyConnection[]>({
  key: SYNCED_SURVEY_CONNECTIONS_KEY,
  defaultValue: [],
  parse: parseSurveyConnections,
});

async function current(): Promise<{
  value: SurveyConnection[];
  setValue: (value: SurveyConnection[]) => Promise<void>;
}> {
  const state = useSurveyConnections.getState();
  if (!state.hydrated) await state.hydrate();
  const row = await db.settings.get(SYNCED_SURVEY_CONNECTIONS_KEY);
  const { value, setValue } = useSurveyConnections.getState();
  return { value: row === undefined ? value : (parseSurveyConnections(row.value) ?? []), setValue };
}

async function liveConnections(nowMs: number): Promise<SurveyConnection[]> {
  return (await current()).value.filter((c) => isConnectionLive(c, nowMs));
}

export async function surveyMoonOreTypeIds(oreNames: readonly string[]): Promise<number[]> {
  const [moonIds, tagged, types] = await Promise.all([
    loadMoonOreTypeIds(),
    loadManualMoonOreTypeIds(),
    loadTypes(),
  ]);
  const wanted = new Set(oreNames);
  return [...new Set([...moonIds, ...tagged])]
    .filter((id) => wanted.has(types[String(id)]?.name ?? ''))
    .sort((a, b) => a - b);
}

export async function startSurveyConnection(
  connection: SurveyConnection
): Promise<SurveyConnection[]> {
  const { value, setValue } = await current();
  const replaced = value.filter((c) => isConnectionLive(c, Date.now()));
  await setValue([connection]);
  return replaced;
}

export async function refreshSurveyConnection(connection: SurveyConnection): Promise<void> {
  const { value, setValue } = await current();
  await setValue(updateSurveyConnection(value, connection, Date.now()));
}

const sameStart = (a: SurveyConnection, b: SurveyConnection) =>
  a.surveyId === b.surveyId && a.characterId === b.characterId && a.connectedAt === b.connectedAt;

export async function restoreSurveyConnections(
  connections: readonly SurveyConnection[],
  started: SurveyConnection | null
): Promise<void> {
  const { value, setValue } = await current();
  if (started !== null && !value.some((c) => sameStart(c, started))) return;
  await setValue([...connections]);
}

export async function removeSurveyConnection(surveyId: string, characterId: number): Promise<void> {
  const { value, setValue } = await current();
  await setValue(value.filter((c) => !(c.surveyId === surveyId && c.characterId === characterId)));
}

async function relabelFromSurveys(
  characterId: number,
  assignments: readonly MiningTaxAssignmentRecord[],
  relabels: readonly SurveyRelabel[]
): Promise<void> {
  const now = Date.now();
  const labelOf = new Map(relabels.map((r) => [r.assignmentId, normalizeLabel(r.label)]));
  const updated = assignments.flatMap((a) => {
    const label = labelOf.get(a.id);
    return label === undefined ? [] : [{ ...a, label, updatedAt: now }];
  });
  if (updated.length === 0) return;
  await putAssignments(updated);
  scheduleSync(characterId, { collections: ['miningTaxAssignments'] });
}

function forCharacter(
  connection: SurveyConnection,
  characterId: number,
  groups: readonly PayeeGroup[]
): SurveyConnection[] {
  if (characterId === connection.characterId) return [connection];
  const group = groups.find((g) => g.members.some((m) => m.id === connection.payeeId));
  if (!group) return [];
  return [
    { ...connection, characterId, payeeId: payeeForCharacter(group.members, characterId).id },
  ];
}

export async function applySurveyConnections(
  ledgers: readonly { characterId: number; entries: readonly MiningLedgerEntry[] }[],
  nowMs = Date.now(),
  accounts?: PayeeRunningAccounts
): Promise<MiningTaxAssignmentRecord[]> {
  const live = await liveConnections(nowMs);
  if (live.length === 0) return [];
  const paid = accounts ?? (await loadPayeeRunningAccounts());
  const created: MiningTaxAssignmentRecord[] = [];
  const payees = await db.payees.toArray();
  const groups = groupPayees(payees);
  for (const ledger of ledgers) {
    const connections = live.flatMap((c) => forCharacter(c, ledger.characterId, groups));
    if (connections.length === 0 || ledger.entries.length === 0) continue;
    const assignments = await db.miningTaxAssignments
      .where('characterId')
      .equals(ledger.characterId)
      .toArray();
    const planned = assignments.map((a) => paid.view(a));
    await relabelFromSurveys(
      ledger.characterId,
      assignments,
      planSurveyRelabels(ledger.entries, planned, connections, nowMs)
    );
    const slices = planSurveyAutoAssign(ledger.entries, planned, connections, nowMs);
    if (slices.length === 0) continue;
    const compressed = await readCompressedOre();
    for (const slice of slices) {
      const payee = payees.find((p) => p.id === slice.connection.payeeId);
      if (!payee) continue;
      try {
        const result = await autoAssignSlice({
          characterId: slice.characterId,
          date: slice.date,
          solarSystemId: slice.solarSystemId,
          payee,
          oreLines: slice.oreLines,
          entryOreLines: slice.entryOreLines,
          taxPct: slice.connection.taxPct,
          compressed,
          ...(slice.label !== undefined ? { label: slice.label } : {}),
          takeOver: { takeovers: slice.takeovers, paid },
        });
        if (result?.ok) created.push(result.value);
      } catch {}
    }
  }
  return created;
}

export async function autoAssignFromSurveys(): Promise<MiningTaxAssignmentRecord[]> {
  const live = await liveConnections(Date.now());
  if (live.length === 0) return [];
  const ledgers = await loadAllCharacterLedgers();
  const created = await applySurveyConnections(ledgers);
  await Promise.all(
    ledgers
      .filter((ledger) => ledger.entries.length > 0)
      .map((ledger) => reconcileAssignments(ledger.characterId, ledger.entries))
  );
  return created;
}
