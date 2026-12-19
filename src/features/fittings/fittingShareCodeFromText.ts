import { fittingShareCode } from './fittingExportText';
import { loadFittingFromText } from './loadFittingFromText';

export async function fittingShareCodeFromText(text: string): Promise<string | null> {
  const outcome = await loadFittingFromText(text);
  if (outcome.kind === 'share') return outcome.code;
  if (outcome.kind === 'failed') return null;
  return fittingShareCode(outcome.fitting);
}
