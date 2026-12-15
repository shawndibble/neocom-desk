import { assetPathHref } from '@/engine/assetPath';

export function assetsSearchHref(name: string, allCharacters: boolean): string {
  const params = new URLSearchParams({ q: name, cat: 'all', bp: 'any' });
  if (allCharacters) params.set('chars', 'all');
  return `${assetPathHref(null, [])}?${params.toString()}`;
}
