// A small cache with a time to live, one shared job per key, and counters.
// One use: a site read again inside five minutes. No timer of its own: a read
// checks the age, and `sweep()` runs from the caller.

export function createCache({ ttlMs = 60_000, max = 500, now = () => Date.now() } = {}) {
  const entries = new Map();
  const flights = new Map();
  const counters = { hits: 0, misses: 0, shared: 0, evictions: 0, writes: 0 };

  const live = (entry, at) => Boolean(entry) && at - entry.at < entry.ttl;

  function trim() {
    while (entries.size > Math.max(1, Number(max) || 1)) {
      const oldest = entries.keys().next().value;
      if (oldest === undefined) break;
      entries.delete(oldest);
      counters.evictions += 1;
    }
  }

  return {
    ttlMs,
    max,
    // The value and its age, or null. An old value is never handed out.
    entry(key) {
      const flag = String(key);
      const entry = entries.get(flag);
      if (!live(entry, now())) {
        if (entry) entries.delete(flag);
        return null;
      }
      counters.hits += 1;
      return { value: entry.value, ageMs: Math.max(0, now() - entry.at) };
    },
    // The value, or null.
    get(key) {
      const hit = this.entry(key);
      if (!hit) {
        counters.misses += 1;
        return null;
      }
      return hit.value;
    },
    set(key, value, ttl = ttlMs) {
      const span = Number(ttl);
      if (!(span > 0)) return null;
      entries.set(String(key), { value, at: now(), ttl: span });
      counters.writes += 1;
      trim();
      return value;
    },
    has(key) {
      return live(entries.get(String(key)), now());
    },
    delete(key) {
      return entries.delete(String(key));
    },
    clear() {
      entries.clear();
      flights.clear();
      return true;
    },
    size() {
      return entries.size;
    },
    // Drops what is too old. Returns how many left.
    sweep() {
      const at = now();
      let gone = 0;
      for (const [key, entry] of entries) {
        if (!live(entry, at)) {
          entries.delete(key);
          gone += 1;
        }
      }
      return gone;
    },
    async memo(key, job, { force = false, ttl = ttlMs } = {}) {
      const flag = String(key ?? '');
      const hit = force ? null : this.entry(flag);
      if (hit) return { value: hit.value, cached: true, ageMs: hit.ageMs, shared: false };
      const waiting = flights.get(flag);
      // A second press for the same key waits for the first read, never a new one.
      if (waiting && !force) {
        counters.shared += 1;
        const value = await waiting;
        const fresh = this.entry(flag);
        return { value, cached: true, ageMs: fresh?.ageMs ?? 0, shared: true };
      }
      const task = Promise.resolve().then(job);
      flights.set(flag, task);
      try {
        const value = await task;
        this.set(flag, value, ttl);
        return { value, cached: false, ageMs: 0, shared: false };
      } finally {
        flights.delete(flag);
      }
    },
    stats() {
      const total = counters.hits + counters.misses;
      return {
        ...counters,
        size: entries.size,
        ttlMs,
        hitRate: total > 0 ? counters.hits / total : 0,
      };
    },
    resetStats() {
      for (const key of Object.keys(counters)) counters[key] = 0;
      return counters;
    },
  };
}
