import { createElement, type SVGProps } from 'react';
import { db } from '@/db';
import { ESI_REGISTRY } from '@/esi/registry';
import { ACTIVE_CHARACTER_KEY } from '@/stores/activeCharacter';
import type { AppShellParameters } from '@/storybook/AppShell';
import { HOUR_MS } from '@/lib/age';
import { PILOTS, VIEWER } from './fleetOpsFixtures';

const SCOPES: readonly string[] = [
  'esi-wallet.read_character_wallet.v1',
  'esi-characters.read_loyalty.v1',
  ESI_REGISTRY.getCharacterStandings.scope,
];

async function signInViewer() {
  const { id } = PILOTS[0]!;
  await db.characters.put({
    characterId: id,
    name: VIEWER,
    ownerHash: 'sample-viewer',
    addedAt: 0,
  });
  await db.tokens.put({
    characterId: id,
    accessToken: 'sample-access-token',
    refreshToken: 'sample-refresh-token',
    expiresAt: Date.now() + HOUR_MS,
    scopes: [...SCOPES],
  });
  await db.settings.put({ key: ACTIVE_CHARACTER_KEY, value: id });
}

export const FLEET_SHELL: AppShellParameters = {
  path: '/fleets',
  scopes: SCOPES,
  seed: signInViewer,
};

const SHIP = 'M0-34 28 30 0 17-28 30Z';

export function FleetGlyph({
  size = '1em',
  ...rest
}: SVGProps<SVGSVGElement> & { size?: number | string }) {
  return createElement(
    'svg',
    {
      width: size,
      height: size,
      viewBox: '0 0 256 256',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 16,
      strokeLinejoin: 'round',
      ...rest,
    },
    ['translate(128 66)', 'translate(64 178)', 'translate(192 178)'].map((transform) =>
      createElement('path', {
        key: transform,
        d: SHIP,
        transform: `${transform} scale(1.6)`,
        vectorEffect: 'non-scaling-stroke',
        strokeWidth: 1.25,
      })
    )
  );
}
