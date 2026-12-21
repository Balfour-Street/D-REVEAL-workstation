interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

export class MemoryTtlCache {
  readonly #entries = new Map<string, CacheEntry<unknown>>();

  get<T>(key: string): T | undefined {
    const entry = this.#entries.get(key);
    if (!entry) return undefined;
    if (Date.now() >= entry.expiresAt) {
      this.#entries.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlMs: number): T {
    if (this.#entries.size >= 512) {
      const now = Date.now();
      for (const [url, row] of this.#entries) if (row.expiresAt <= now) this.#entries.delete(url);
      if (this.#entries.size >= 512) this.#entries.delete(this.#entries.keys().next().value!);
    }
    this.#entries.set(key, { value, expiresAt: Date.now() + ttlMs });
    return value;
  }

  clear(): void {
    this.#entries.clear();
  }
}
