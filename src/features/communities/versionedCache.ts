export interface BoardVersion {
  stamp: number;
  reset: number;
}

export function createVersionedCache<T>(maxAgeMs: number) {
  const entries = new Map<string, BoardVersion & { value: T; loadedAt: number }>();
  return {
    clear: () => entries.clear(),
    async load(
      key: string,
      version: BoardVersion,
      now: number,
      read: {
        whole: () => Promise<T>;
        delta: (held: T) => Promise<T>;
        keep?: (value: T) => boolean;
      }
    ): Promise<T> {
      const held = entries.get(key);
      if (held && now - held.loadedAt < maxAgeMs && held.reset === version.reset) {
        if (held.stamp === version.stamp) return held.value;
        try {
          const value = await read.delta(held.value);
          entries.set(key, { ...version, value, loadedAt: held.loadedAt });
          return value;
        } catch (err) {
          console.warn('Community board delta could not be read; reading it whole', err);
        }
      }
      const value = await read.whole();
      if (read.keep?.(value) ?? true) entries.set(key, { ...version, value, loadedAt: now });
      else entries.delete(key);
      return value;
    },
  };
}
