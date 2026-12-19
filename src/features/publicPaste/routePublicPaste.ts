import { classifyPaste } from '@/app/pasteRouting';

export type PublicPaste =
  | { kind: 'fitting'; code: string }
  | { kind: 'appraisal'; text: string }
  | { kind: 'survey'; text: string }
  | { kind: 'dscan'; text: string }
  | { kind: 'local'; text: string }
  | { kind: 'login' }
  | { kind: 'unreadable' };

const UNREADABLE: PublicPaste = { kind: 'unreadable' };

async function fittingCode(text: string): Promise<PublicPaste> {
  const { fittingShareCodeFromText } = await import('@/features/fittings/fittingShareCodeFromText');
  const code = await fittingShareCodeFromText(text);
  return code === null ? UNREADABLE : { kind: 'fitting', code };
}

export async function routePublicPaste(text: string): Promise<PublicPaste> {
  try {
    const { destination, degraded } = await classifyPaste(text);
    if (destination === null || (degraded && destination === 'pilotList')) return UNREADABLE;
    if (destination === 'appraisal' || destination === 'survey' || destination === 'dscan')
      return { kind: destination, text };
    if (destination === 'pilotList') return { kind: 'local', text };
    if (destination === 'fitting') return await fittingCode(text);
    return { kind: 'login' };
  } catch {
    return UNREADABLE;
  }
}
