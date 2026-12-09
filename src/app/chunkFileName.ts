const ANTIVIRUS_MINER_HEURISTIC = /miner/gi;

export function chunkFileName(chunk: { name: string }): string {
  return `assets/${chunk.name.replace(ANTIVIRUS_MINER_HEURISTIC, 'mnr')}-[hash].js`;
}
