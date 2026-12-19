import { createLanguageNumberFormat } from './numberLocale';

export const formatCompactNumber = createLanguageNumberFormat({
  notation: 'compact',
  maximumFractionDigits: 1,
});
