export function systemDotlanUrl(systemName: string): string {
  return `https://evemaps.dotlan.net/system/${encodeURIComponent(systemName.replace(/ /g, '_'))}`;
}
