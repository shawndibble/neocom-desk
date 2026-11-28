export function isEnterCommit(e: { key: string; nativeEvent: { isComposing: boolean } }): boolean {
  return e.key === 'Enter' && !e.nativeEvent.isComposing;
}
