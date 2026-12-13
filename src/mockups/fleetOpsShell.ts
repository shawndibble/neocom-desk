import * as Icon from '@/components/ui/icons';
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

export const FleetGlyph = Icon.ScheduledPush;
