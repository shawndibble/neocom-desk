import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { json } from './esi';
import { HOUR_MS as HOUR } from '../../../../../src/lib/age';
import { worldNow } from '../../world/clock';

const systems = JSON.parse(
  readFileSync(new URL('../../../../../public/data/market/systems.json', import.meta.url), 'utf8')
) as { id: number; name: string; security: number; regionId: number }[];
const idOf = (name: string) => {
  const row = systems.find((s) => s.name === name);
  if (!row) throw new Error(`V10: no system ${name}`);
  return row;
};

const THERA = 31000005;
const REGION: Record<number, string> = {
  10000032: 'Sinq Laison',
  10000058: 'Fountain',
  10000002: 'The Forge',
  10000064: 'Essence',
};

interface Hole {
  exit: string;
  hours: number;
  size: 'medium' | 'large' | 'xlarge';
  type: string;
}

const HOLES: Hole[] = [
  { exit: 'Eglennaert', hours: 14.5, size: 'xlarge', type: 'Q063' },
  { exit: 'CL-BWB', hours: 12.2, size: 'xlarge', type: 'F135' },
  { exit: 'Botane', hours: 2.1, size: 'xlarge', type: 'Q063' },
  { exit: 'YRNJ-8', hours: 2.4, size: 'xlarge', type: 'F135' },
  { exit: 'Yona', hours: 11.3, size: 'large', type: 'E545' },
  { exit: 'Jita', hours: 6.4, size: 'large', type: 'Q063' },
  { exit: 'Hophib', hours: 2.6, size: 'large', type: 'F135' },
];

export function scoutSignatures() {
  return HOLES.map((hole, index) => {
    const system = idOf(hole.exit);
    const space = system.security >= 0.45 ? 'hs' : system.security > 0 ? 'ls' : 'ns';
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    return {
      id: String(81_000 + index),
      signature_type: 'wormhole',
      out_system_id: THERA,
      out_system_name: 'Thera',
      out_signature: `${letters[(index * 3) % 24]}${letters[(index * 5 + 2) % 24]}${letters[(index * 7 + 4) % 24]}-${100 + index * 13}`,
      in_system_id: system.id,
      in_system_name: system.name,
      in_system_class: space,
      in_region_name: REGION[system.regionId] ?? 'Unknown',
      in_signature: `${letters[(index * 11 + 1) % 24]}${letters[(index * 3 + 5) % 24]}${letters[(index * 13 + 3) % 24]}-${200 + index * 17}`,
      wh_type: hole.type,
      max_ship_size: hole.size,
      expires_at: new Date(worldNow() + hole.hours * HOUR).toISOString(),
      created_at: new Date(worldNow() - (16 - hole.hours) * HOUR).toISOString(),
      wh_exits_outward: true,
      remaining_hours: hole.hours,
    };
  });
}

const BRIDGES: { id: number; from: string; to: string; label: string }[] = [
  { id: 1_041_000_100_001, from: 'O-ZXUV', to: 'PNQY-Y', label: 'Lattice Span' },
  { id: 1_041_000_100_002, from: 'PNQY-Y', to: 'O-ZXUV', label: 'Lattice Span' },
];

export async function installV10Travel(page: Page) {
  await page.route(/api\.eve-scout\.com\/v2\/public\/signatures/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(scoutSignatures()),
    })
  );
  await page.route(/esi\.evetech\.net\/.*characters\/\d+\/search/, (route) => {
    const url = new URL(route.request().url());
    if (!url.searchParams.get('categories')?.includes('structure')) return route.fallback();
    return json(route, { structure: BRIDGES.map((bridge) => bridge.id) });
  });
  await page.route(/esi\.evetech\.net\/.*universe\/structures\/(\d+)\/?(\?.*)?$/, (route) => {
    const id = Number(/structures\/(\d+)/.exec(route.request().url())![1]);
    const bridge = BRIDGES.find((entry) => entry.id === id);
    if (!bridge) return route.fallback();
    return json(route, {
      name: `${bridge.from} » ${bridge.to} - ${bridge.label}`,
      owner_id: 98_000_001,
      solar_system_id: idOf(bridge.from).id,
      type_id: 35841,
      position: { x: 1, y: 2, z: 3 },
    });
  });
}
