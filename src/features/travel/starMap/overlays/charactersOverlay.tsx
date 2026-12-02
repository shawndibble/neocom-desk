import { useCallback, useMemo } from 'react';
import { loadCharacterSolarSystemId } from '@/features/character/location';
import { useCharacters } from '@/features/character/useCharacters';
import { characterPortraitUrl } from '@/lib/eveImages';
import { MINUTE_MS } from '@/lib/age';
import { mapWithConcurrencyLimit } from '@/lib/concurrency';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { useNow } from '@/lib/useNow';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { MAP_BG } from '../starMapRender';
import { useMapOverlay } from '../starMapContext';
import { ROUTE_COLOR } from './routeDrawing';
import type { OverlayFrame } from './types';

const SIZE = 20;
const LIFT = 16;
const STEP = 22;
const RING_OTHER = '#586c86';
const CONCURRENCY = 4;
const REFRESH_MS = 5 * MINUTE_MS;

interface Pilot {
  characterId: number;
  systemId: number;
  portrait: HTMLImageElement | null;
}

function loadPortrait(characterId: number): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = characterPortraitUrl(characterId, 64);
  });
}

export default function CharactersOverlay() {
  const characters = useCharacters();
  const activeId = useActiveCharacter((s) => s.activeCharacterId);
  const key = characters.map((c) => c.characterId).join(',');
  const refresh = Math.floor(useNow() / REFRESH_MS);
  const loader = useCallback(async (): Promise<Pilot[]> => {
    const ids = key.split(',').map(Number);
    const found: (Pilot | null)[] = ids.map(() => null);
    await mapWithConcurrencyLimit([...ids.entries()], CONCURRENCY, async ([i, characterId]) => {
      const [systemId, portrait] = await Promise.all([
        loadCharacterSolarSystemId(characterId).catch(() => null),
        loadPortrait(characterId),
      ]);
      if (systemId !== null) found[i] = { characterId, systemId, portrait };
    });
    return found.filter((p) => p !== null);
  }, [key]);
  const pilots = useKeptLoad(
    useKeyedLoad(key === '' ? null : `${key}@${refresh}`, loader),
    key
  ).data;

  const frame = useMemo<OverlayFrame | null>(() => {
    if (!pilots || pilots.length === 0) return null;
    return {
      id: 'characters',
      order: 80,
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
          ctx.strokeStyle = pilot.characterId === activeId ? ROUTE_COLOR : RING_OTHER;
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
