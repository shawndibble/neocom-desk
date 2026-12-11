const ANTIVIRUS_MINER_HEURISTIC = /miner/gi;

export function chunkFileName(chunk: { name: string }): string {
  return `assets/${chunk.name.replace(ANTIVIRUS_MINER_HEURISTIC, 'mnr')}-[hash].js`;
}

export function antivirusFlaggedUrls(
  fileNames: readonly string[],
  importMap: Record<string, string>
): string[] {
  const urls = [...fileNames, ...Object.keys(importMap), ...Object.values(importMap)];
  return [...new Set(urls.filter((url) => /miner/i.test(url)))];
}

const ANTIVIRUS_MINER_KEY = /\bminer:\[/;

export function antivirusFlaggedCode(bundle: Record<string, { code?: string }>): string[] {
  return Object.entries(bundle)
    .filter(([, item]) => item.code !== undefined && ANTIVIRUS_MINER_KEY.test(item.code))
    .map(([fileName]) => fileName);
}
