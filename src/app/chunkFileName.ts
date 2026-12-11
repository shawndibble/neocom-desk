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
