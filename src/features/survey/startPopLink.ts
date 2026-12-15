import { create } from 'zustand';
import { loadSharedPopsCached } from '@/features/notifications/sharedPopsCache';
import { findSharedPop, isAlreadyLinked, linkSharedPopSurvey } from '@/sync/sharedPops';
import { dismissPopLink, useDismissedPopLinks } from './surveyPref';

export interface StartPopLink {
  popId: string;
  status: 'linking' | 'linked' | 'fallback' | 'taken' | 'replaceFailed';
}

export const useStartPopLinks = create<{ bySurvey: Record<string, StartPopLink | undefined> }>(
  () => ({ bySurvey: {} })
);

function record(surveyId: string, link: StartPopLink | undefined): void {
  useStartPopLinks.setState((s) => ({ bySurvey: { ...s.bySurvey, [surveyId]: link } }));
}

async function stopAsking(surveyId: string): Promise<void> {
  await useDismissedPopLinks.getState().hydrate();
  const { value, setValue } = useDismissedPopLinks.getState();
  await setValue(dismissPopLink(value, surveyId));
}

export async function dismissStartPop(surveyId: string): Promise<void> {
  await stopAsking(surveyId);
  record(surveyId, undefined);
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
      characterId: findSharedPop(pops, popId)?.viewerCharacterIds?.[0] ?? characterId,
    });
  } catch (error) {
    const firstSend = isAlreadyLinked(error) ? 'taken' : 'fallback';
    record(surveyId, { popId, status: replace ? 'replaceFailed' : firstSend });
    return;
  }
  record(surveyId, { popId, status: 'linked' });
  await stopAsking(surveyId).catch(() => undefined);
  void loadSharedPopsCached(Date.now(), 0).catch(() => undefined);
}
