import { MAX_SLOTS_PER_CATEGORY } from '@/engine/fittings/fittingShare';
import type { EftSlotLookup } from './eftLoader';
import type { LoadParts, LoadWarning, LoadWarningKind } from './load';
import {
  FITTING_SLOT_KINDS,
  type FittingCargoItem,
  type FittingDrone,
  type FittingFighter,
  type FittingModule,
  type FittingSlotKind,
} from './types';
import { isFighter, squadronsOf } from './fighters';

export type LoadInput =
  | { kind: 'eft'; text: string }
  | { kind: 'dna'; dna: string }
  | { kind: 'share'; code: string }
  | { kind: 'killmail'; killmailId: number; hash?: string }
  | { kind: 'eveWorkbench'; fitId: string }
  | { kind: 'unknown' };

const DNA = /^\d+(?::\d+_?;\d+)+:*$/;
const DNA_IN_TEXT = /fitting:(\d+(?::\d+_?;\d+)+:*)/i;
const EFT_HEADER = /^\s*\[[^\]\n]+,[^\]\n]*\]/;
const BARE_EFT_HEADER = /^\s*\[[^\]\n]+\]/;
const ZKILL = /zkillboard\.com\/kill\/(\d+)/i;
const ESI_KILL = /\/killmails\/(\d+)\/([0-9a-f]{40})/i;
const WORKBENCH_FIT_PATH = /^\/fit(?:\/([^/]*))?(?:\/|$)/i;

function classifyPlain(text: string): LoadInput {
  const trimmed = text.trim().replace(/^dna:(?=\d)/i, '');
  if (EFT_HEADER.test(trimmed)) return { kind: 'eft', text: trimmed };
  if (DNA.test(trimmed)) return { kind: 'dna', dna: trimmed };
  const chat = DNA_IN_TEXT.exec(trimmed);
  if (chat) return { kind: 'dna', dna: chat[1] };
  if (BARE_EFT_HEADER.test(trimmed)) return { kind: 'eft', text: trimmed };
  return { kind: 'unknown' };
}

export function classifyLoadInput(input: string): LoadInput {
  const text = input.trim();
  const esi = ESI_KILL.exec(text);
  if (esi) return { kind: 'killmail', killmailId: Number(esi[1]), hash: esi[2].toLowerCase() };
  const zkill = ZKILL.exec(text);
  if (zkill) return { kind: 'killmail', killmailId: Number(zkill[1]) };

  if (/^https?:\/\//i.test(text)) {
    try {
      const url = new URL(text);
      const code = url.searchParams.get('f');
      if (code && /\/fittings(\/edit)?\/?$/.test(url.pathname)) return { kind: 'share', code };
      const workbenchFit = WORKBENCH_FIT_PATH.exec(url.pathname);
      if (/(^|\.)eveworkbench\.com$/i.test(url.hostname) && workbenchFit) {
        return { kind: 'eveWorkbench', fitId: (workbenchFit[1] ?? '').toLowerCase() };
      }
      if (/(^|\.)eveship\.fit$/i.test(url.hostname)) {
        const fit = url.searchParams.get('fit') ?? decodeURIComponent(url.hash.replace(/^#/, ''));
        return classifyPlain(fit);
      }
    } catch {}
    return { kind: 'unknown' };
  }
  return classifyPlain(text);
}

function unresolved(text: string, warning: { reason: string } & LoadWarningKind): LoadWarning {
  return { line: 1, text, ...warning };
}

function sortModules(modules: FittingModule[]): void {
  modules.sort(
    (a, b) =>
      FITTING_SLOT_KINDS.indexOf(a.slot) - FITTING_SLOT_KINDS.indexOf(b.slot) ||
      a.slotIndex - b.slotIndex
  );
}

export interface LooseItem {
  typeId: number;
  quantity: number;
}

export function placeLooseItems(
  hullTypeId: number,
  items: readonly LooseItem[],
  slotByTypeId: EftSlotLookup,
  problems: LoadWarning[] = []
): LoadParts {
  const modules: FittingModule[] = [];
  const drones: FittingDrone[] = [];
  const cargo: FittingCargoItem[] = [];
  const fighters: FittingFighter[] = [];
  const next: Record<FittingSlotKind, number> = {
    high: 0,
    medium: 0,
    low: 0,
    rig: 0,
    subsystem: 0,
  };

  for (const { typeId, quantity } of items) {
    const rack = slotByTypeId[typeId];
    if (rack === 'drone') {
      drones.push({ typeId, quantity, state: 'online' });
    } else if (isFighter(typeId)) {
      fighters.push(...squadronsOf(typeId, quantity));
    } else if (rack === undefined) {
      cargo.push({ typeId, quantity });
    } else {
      for (let i = 0; i < quantity; i++) {
        const slotIndex = next[rack];
        if (slotIndex >= MAX_SLOTS_PER_CATEGORY) {
          problems.push(
            unresolved(String(typeId), {
              reason: `too many ${rack} slots`,
              kind: 'too-many-slots',
              rack,
            })
          );
          break;
        }
        next[rack] = slotIndex + 1;
        modules.push({ slot: rack, slotIndex, typeId, state: 'active' });
      }
    }
  }
  sortModules(modules);
  return {
    hullTypeId,
    modules,
    drones,
    cargo,
    ...(fighters.length > 0 ? { fighters } : {}),
    unresolved: problems,
  };
}

export function loadDnaFitting(dna: string, slotByTypeId: EftSlotLookup): LoadParts {
  const [hull, ...entries] = dna.split(':').filter((part) => part !== '');
  const hullTypeId = Number(hull);
  if (!Number.isInteger(hullTypeId)) {
    return {
      hullTypeId: null,
      unresolved: [unresolved(dna, { reason: 'unknown ship', kind: 'unknown-ship' })],
    };
  }

  const problems: LoadWarning[] = [];
  const items: LooseItem[] = [];
  for (const entry of entries) {
    const [idPart, qtyPart] = entry.split(';');
    const typeId = Number(idPart.replace(/_$/, ''));
    const quantity = Number(qtyPart);
    if (!Number.isInteger(typeId) || !Number.isInteger(quantity) || quantity < 1) {
      problems.push(unresolved(entry, { reason: 'malformed item', kind: 'malformed-item' }));
      continue;
    }
    items.push({ typeId, quantity });
  }
  return placeLooseItems(hullTypeId, items, slotByTypeId, problems);
}

export interface KillmailVictim {
  ship_type_id: number;
  items?: {
    item_type_id: number;
    flag: number;
    quantity_destroyed?: number;
    quantity_dropped?: number;
    singleton: number;
  }[];
}

const SLOT_FLAG_BASES: readonly { rack: FittingSlotKind; base: number }[] = [
  { rack: 'low', base: 11 },
  { rack: 'medium', base: 19 },
  { rack: 'high', base: 27 },
  { rack: 'rig', base: 92 },
  { rack: 'subsystem', base: 125 },
];
const DRONE_BAY_FLAG = 87;
const CARGO_FLAG = 5;

function slotFromFlag(flag: number): { rack: FittingSlotKind; slotIndex: number } | null {
  for (const { rack, base } of SLOT_FLAG_BASES) {
    const slotIndex = flag - base;
    if (slotIndex >= 0 && slotIndex < MAX_SLOTS_PER_CATEGORY) return { rack, slotIndex };
  }
  return null;
}

export type KillmailItemPlace =
  | { kind: 'module' | 'charge'; rack: FittingSlotKind; slotIndex: number }
  | { kind: 'drone' | 'cargo' | 'other' };

export function classifyKillmailItem(
  { item_type_id, flag }: { item_type_id: number; flag: number },
  slotByTypeId: EftSlotLookup
): KillmailItemPlace {
  const slot = slotFromFlag(flag);
  if (slot !== null) {
    return { kind: slotByTypeId[item_type_id] === slot.rack ? 'module' : 'charge', ...slot };
  }
  if (flag === DRONE_BAY_FLAG && slotByTypeId[item_type_id] === 'drone') return { kind: 'drone' };
  return { kind: flag === DRONE_BAY_FLAG || flag === CARGO_FLAG ? 'cargo' : 'other' };
}

function mergeCargo(items: FittingCargoItem[]): FittingCargoItem[] {
  const byType = new Map<number, number>();
  for (const { typeId, quantity } of items) {
    byType.set(typeId, (byType.get(typeId) ?? 0) + quantity);
  }
  return [...byType].map(([typeId, quantity]) => ({ typeId, quantity }));
}

export function killmailVictimToLoadResult(
  victim: KillmailVictim,
  slotByTypeId: EftSlotLookup
): LoadParts {
  const modules: FittingModule[] = [];
  const drones: FittingDrone[] = [];
  const cargo: FittingCargoItem[] = [];
  const charges = new Map<number, number>();

  for (const item of victim.items ?? []) {
    const quantity = (item.quantity_destroyed ?? 0) + (item.quantity_dropped ?? 0);
    if (quantity < 1) continue;
    const place = classifyKillmailItem(item, slotByTypeId);
    if (place.kind === 'module') {
      modules.push({
        slot: place.rack,
        slotIndex: place.slotIndex,
        typeId: item.item_type_id,
        state: 'active',
      });
    } else if (place.kind === 'charge') {
      charges.set(item.flag, item.item_type_id);
    } else if (place.kind === 'drone') {
      drones.push({ typeId: item.item_type_id, quantity, state: 'online' });
    } else if (place.kind === 'cargo') {
      cargo.push({ typeId: item.item_type_id, quantity });
    }
  }

  for (const module of modules) {
    const base = SLOT_FLAG_BASES.find((b) => b.rack === module.slot)?.base ?? 0;
    const chargeTypeId = charges.get(base + module.slotIndex);
    if (chargeTypeId !== undefined) module.chargeTypeId = chargeTypeId;
  }
  sortModules(modules);
  return {
    hullTypeId: victim.ship_type_id,
    modules,
    drones,
    cargo: mergeCargo(cargo),
    unresolved: [],
  };
}
