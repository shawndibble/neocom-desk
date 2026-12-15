import { useMemo, useState } from 'react';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { loadShipTree } from '@/sde/loadSde';
import {
  factionBackground,
  readBackground,
  saveBackground,
  type ShipBackground,
} from './shipBackground';

export function useShipBackground(typeId: number) {
  const shipTree = useAsyncLoad(loadShipTree);
  const factionId = useMemo(
    () => shipTree.data?.ships.find((ship) => ship.typeID === typeId)?.factionID,
    [shipTree.data, typeId]
  );
  const [picked, setPicked] = useState<{ typeId: number; background: ShipBackground } | null>(null);
  const background =
    (picked?.typeId === typeId ? picked.background : readBackground(typeId)) ??
    factionBackground(factionId);
  const pick = (next: ShipBackground) => {
    setPicked({ typeId, background: next });
    saveBackground(typeId, next);
  };
  const [treeSettled, setTreeSettled] = useState(false);
  if (!treeSettled && (shipTree.status === 'ready' || shipTree.status === 'failed'))
    setTreeSettled(true);
  const ready = treeSettled || picked?.typeId === typeId || readBackground(typeId) !== null;
  return { background, pick, ready };
}
