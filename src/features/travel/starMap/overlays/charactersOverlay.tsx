import { useCallback, useMemo, useRef } from 'react';
import { loadCharacterSolarSystemRead } from '@/features/character/location';
import { useCharacters } from '@/features/character/useCharacters';
import { characterPortraitUrl } from '@/lib/eveImages';
import { MINUTE_MS } from '@/lib/age';
import { mapWithConcurrencyLimit } from '@/lib/concurrency';
import { useWindowedLoad } from '@/lib/useAsyncLoad';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { MAP_BG, SLATE } from '../canvasKit';
import { useMapOverlay } from '../starMapContext';
import { ROUTE_COLOR } from './routeDrawing';
import type { OverlayFrame } from './types';

export const order = 80;

const SIZE = 20;
const LIFT = 16;
const STEP = 22;
const CONCURRENCY = 4;
const REFRESH_MS = MINUTE_MS / 2;
const BACKOFF_MS = 5 * MINUTE_MS;

interface Hold {
  until: number;
  systemId: number | null;
}

async function liveSystemId(characterId: number, holds: Map<number, Hold>): Promise<number | null> {
  const location = await loadCharacterSolarSystemRead(characterId).catch(() => null);
  const systemId = location?.systemId ?? null;
  if (location?.fromCache !== false || systemId === null) {
    holds.set(characterId, { until: Date.now() + BACKOFF_MS, systemId });
  }
  return systemId;
}

interface Pilot {
  characterId: number;
  systemId: number;
  portrait: HTMLImageElement | null;
}

const portraits = new Map<number, Promise<HTMLImageElement | null>>();

function loadPortrait(characterId: number): Promise<HTMLImageElement | null> {
  let portrait = portraits.get(characterId);
  if (!portrait) {
    portrait = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => {
        portraits.delete(characterId);
        resolve(null);
      };
      img.src = characterPortraitUrl(characterId, 64);
    });
    portraits.set(characterId, portrait);
  }
  return portrait;
}

export default function CharactersOverlay() {
  const characters = useCharacters();
  const activeId = useActiveCharacter((s) => s.activeCharacterId);
  const key = characters.map((c) => c.characterId).join(',');
  const holds = useRef(new Map<number, Hold>());
  const loader = useCallback(async (): Promise<Pilot[]> => {
    const ids = key.split(',').map(Number);
    const found: (Pilot | null)[] = ids.map(() => null);
    await mapWithConcurrencyLimit([...ids.entries()], CONCURRENCY, async ([i, characterId]) => {
      const hold = holds.current.get(characterId);
      const [systemId, portrait] = await Promise.all([
        hold && Date.now() < hold.until ? hold.systemId : liveSystemId(characterId, holds.current),
        loadPortrait(characterId),
      ]);
      if (systemId !== null) found[i] = { characterId, systemId, portrait };
    });
    return found.filter((p) => p !== null);
  }, [key]);
  const pilots = useWindowedLoad(key === '' ? null : key, loader, REFRESH_MS).data;

  const frame = useMemo<OverlayFrame | null>(() => {
    if (!pilots || pilots.length === 0) return null;
    return {
      id: 'characters',
      order,
      labelIds: [...new Set(pilots.map((p) => p.systemId))],
      draw: ({ ctx, toScreen }) => {
        const seen = new Map<number, number>();
        for (const pilot of pilots) {
          const at = toScreen(pilot.systemId);
          if (!at) continue;
          const n = seen.get(pilot.systemId) ?? 0;
          seen.set(pilot.systemId, n + 1);
          const x = at.x + n * STEP;
          const y = at.y - LIFT;
          ctx.save();
          ctx.beginPath();
          ctx.arc(x, y, SIZE / 2, 0, Math.PI * 2);
          ctx.fillStyle = MAP_BG;
          ctx.fill();
          ctx.clip();
          if (pilot.portrait) ctx.drawImage(pilot.portrait, x - SIZE / 2, y - SIZE / 2, SIZE, SIZE);
          ctx.restore();
          ctx.strokeStyle = pilot.characterId === activeId ? ROUTE_COLOR : SLATE;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x, y, SIZE / 2, 0, Math.PI * 2);
          ctx.stroke();
        }
      },
    };
  }, [pilots, activeId]);
  useMapOverlay(frame);
  return null;
}
