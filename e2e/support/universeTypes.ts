import type { Page } from '@playwright/test';
import { answerSde, sdeType } from './mockSde';

export async function answerAnyType(page: Page, groupId = 46): Promise<void> {
  await answerSde(page, 'types', (id) => sdeType(id, `Type ${id}`, groupId));
}
