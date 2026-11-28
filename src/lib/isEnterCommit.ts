const IME_PROCESS_KEY_CODE = 229;

export function isEnterCommit(e: {
  key: string;
  nativeEvent: { isComposing: boolean; keyCode?: number };
}): boolean {
  return (
    e.key === 'Enter' &&
    !e.nativeEvent.isComposing &&
    e.nativeEvent.keyCode !== IME_PROCESS_KEY_CODE
  );
}
