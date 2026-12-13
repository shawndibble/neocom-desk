import type { CharacterPlanetDetail, PlanetPin } from '@/esi/endpoints';
import type { PiData } from '@/sde/types';
import { factorySchematicId } from '@/engine/pi/colonyPins';
import { productBySchematicId } from '@/engine/pi/productMap';

export interface ColonyTemplateMeta {
  comment: string;
  commandCenterLevel: number;
  radiusKm: number | null;
  planetTypeId: number;
}

export interface ColonyTemplate {
  CmdCtrLv: number;
  Cmt: string;
  Diam: number;
  L: { D: number; Lv: number; S: number }[];
  P: { H: number; La: number; Lo: number; S: number | null; T: number }[];
  Pln: number;
  R: { P: number[]; Q: number; T: number }[];
}

export function colonyTemplate(
  detail: CharacterPlanetDetail,
  pi: PiData,
  meta: ColonyTemplateMeta
): ColonyTemplate | null {
  if (meta.radiusKm === null) return null;

  const commandCenterTypes = new Set(pi.infrastructure.commandCenterTypeIds);
  const isCommandCenter = (pin: PlanetPin) => commandCenterTypes.has(pin.type_id);
  const commandCenterIds = new Set(detail.pins.filter(isCommandCenter).map((pin) => pin.pin_id));
  const pins = detail.pins.filter((pin) => !isCommandCenter(pin));
  if (pins.length === 0) return null;

  const productBySchematic = productBySchematicId(pi);
  const templatePins: ColonyTemplate['P'] = [];
  for (const pin of pins) {
    const schematicId = factorySchematicId(pin);
    const product =
      schematicId === undefined
        ? pin.extractor_details?.product_type_id
        : productBySchematic.get(schematicId);
    if (schematicId !== undefined && product === undefined) return null;
    templatePins.push({
      H: pin.extractor_details?.heads.length ?? 0,
      La: pin.latitude,
      Lo: pin.longitude,
      S: product ?? null,
      T: pin.type_id,
    });
  }

  const position = new Map(pins.map((pin, i) => [pin.pin_id, i + 1]));
  const positions = (pinIds: number[]): number[] | null => {
    const found = pinIds.map((id) => position.get(id));
    return found.every((index) => index !== undefined) ? found : null;
  };
  const touchesCommandCenter = (pinIds: number[]) => pinIds.some((id) => commandCenterIds.has(id));

  const links: ColonyTemplate['L'] = [];
  for (const link of detail.links) {
    const ends = [link.source_pin_id, link.destination_pin_id];
    if (touchesCommandCenter(ends)) continue;
    const found = positions(ends);
    if (!found) return null;
    links.push({ D: found[1], Lv: link.link_level, S: found[0] });
  }

  const routes: ColonyTemplate['R'] = [];
  for (const route of detail.routes) {
    const path = [route.source_pin_id, ...(route.waypoints ?? []), route.destination_pin_id];
    if (touchesCommandCenter(path)) continue;
    const found = positions(path);
    if (!found) return null;
    routes.push({ P: found, Q: route.quantity, T: route.content_type_id });
  }

  return {
    CmdCtrLv: meta.commandCenterLevel,
    Cmt: meta.comment,
    Diam: meta.radiusKm * 2,
    L: links,
    P: templatePins,
    Pln: meta.planetTypeId,
    R: routes,
  };
}

export function colonyTemplateJson(template: ColonyTemplate): string {
  return JSON.stringify(template).replace(/(?<="(?:Diam|La|Lo)":)\d+(?=[,}])/g, '$&.0');
}
