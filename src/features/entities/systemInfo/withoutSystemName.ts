export function withoutSystemName(placeName: string, systemName: string): string {
  return placeName.startsWith(`${systemName} `)
    ? placeName.slice(systemName.length + 1).replace(/^- /, '')
    : placeName;
}
