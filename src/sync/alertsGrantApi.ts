import { callRouted } from './routedCallable';
import { ensureSignedIn } from './syncAuth';

export async function saveAlertGrantRemote(tokens: {
  accessToken: string;
  refreshToken: string;
}): Promise<{ nearby?: boolean; mail?: boolean; fleet?: boolean; notifications?: boolean }> {
  const saved = await callRouted<
    typeof tokens,
    {
      characterId: number;
      enabledAt: number;
      nearby?: boolean;
      mail?: boolean;
      fleet?: boolean;
      notifications?: boolean;
    }
  >('saveAlertGrant', tokens, undefined);
  const flag = (value: boolean | undefined) => (typeof value === 'boolean' ? value : undefined);
  const { nearby, mail, fleet, notifications } = {
    nearby: flag(saved.nearby),
    mail: flag(saved.mail),
    fleet: flag(saved.fleet),
    notifications: flag(saved.notifications),
  };
  return {
    ...(nearby === undefined ? {} : { nearby }),
    ...(mail === undefined ? {} : { mail }),
    ...(fleet === undefined ? {} : { fleet }),
    ...(notifications === undefined ? {} : { notifications }),
  };
}

export async function deleteAlertGrantRemote(characterId: number): Promise<void> {
  await ensureSignedIn(characterId);
  await callRouted<Record<string, never>, { deleted: boolean; revoked: boolean }>(
    'deleteAlertGrant',
    {},
    characterId
  );
}
