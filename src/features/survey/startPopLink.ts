import { create } from 'zustand';
import { loadSharedPopsCached } from '@/features/notifications/sharedPopsCache';
import { linkSharedPopSurvey } from '@/sync/sharedPops';
import { dismissPopLink, useDismissedPopLinks } from './surveyPref';

export interface StartPopLink {
  popId: string;
  status: 'linking' | 'linked' | 'taken' | 'failed';
  failed?: boolean;
}

export const useStartPopLinks = create<{ bySurvey: Record<string, StartPopLink | undefined> }>(
  () => ({ bySurvey: {} })
);

export const isAlreadyLinked = (error: unknown): boolean => {
  const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
  return (
    String(code ?? '').endsWith('failed-precondition') &&
    String(message ?? '').includes('already linked')
  );
};

function record(surveyId: string, link: StartPopLink | undefined): void {
  useStartPopLinks.setState((s) => ({ bySurvey: { ...s.bySurvey, [surveyId]: link } }));
}

async function stopAsking(surveyId: string): Promise<void> {
  await useDismissedPopLinks.getState().hydrate();
  const { value, setValue } = useDismissedPopLinks.getState();
  await setValue(dismissPopLink(value, surveyId));
}

export async function dismissStartPop(surveyId: string): Promise<void> {
  record(surveyId, undefined);
  await stopAsking(surveyId);
}

export async function linkStartPop(
  popId: string,
  surveyId: string,
  characterId: number,
  { replace = false }: { replace?: boolean } = {}
): Promise<void> {
  record(surveyId, { popId, status: 'linking' });
  try {
    const pops = await loadSharedPopsCached().catch(() => []);
    await linkSharedPopSurvey(popId, surveyId, {
      onlyIfUnlinked: !replace,
      characterId: pops.find((p) => p.id === popId)?.viewerCharacterIds?.[0] ?? characterId,
    });
  } catch (error) {
    if (replace) record(surveyId, { popId, status: 'taken', failed: true });
    else record(surveyId, { popId, status: isAlreadyLinked(error) ? 'taken' : 'failed' });
    return;
  }
  record(surveyId, { popId, status: 'linked' });
  await stopAsking(surveyId).catch(() => undefined);
  void loadSharedPopsCached(Date.now(), 0).catch(() => undefined);
}
