import "server-only";

// In-memory fixed-window rate limiting per client. Each app container keeps
// its own counts, which is enough for one server (production and staging are
// limited separately). Counts reset when the container restarts.
// A fixed window lets a client send up to twice the limit around a window
// boundary; that is fine for slowing down abuse.

export type RateLimitResult =
  { allowed: true } | { allowed: false; retryAfterSeconds: number };

export type RateLimiterOptions = {
  /** Requests allowed per window and key. */
  limit: number;
  windowMs: number;
  /** Most keys kept at once; the oldest are dropped first. */
  maxKeys?: number;
  /** Clock, for tests. */
  now?: () => number;
};

type Window = { start: number; count: number };

/** Returns a function that counts one request for `key` and says if it is allowed. */
export function createRateLimiter({
  limit,
  windowMs,
  maxKeys = 10_000,
  now = Date.now,
}: RateLimiterOptions): (key: string) => RateLimitResult {
  const windows = new Map<string, Window>();

  return (key) => {
    const time = now();
    let window = windows.get(key);

    if (!window || time - window.start >= windowMs) {
      windows.delete(key);
      makeRoom(time);
      window = { start: time, count: 0 };
      windows.set(key, window); // Map order = oldest window first
    }

    window.count += 1;
    if (window.count <= limit) {
      return { allowed: true };
    }
    const msLeft = window.start + windowMs - time;
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil(msLeft / 1000)),
    };
  };

  function makeRoom(time: number) {
    if (windows.size < maxKeys) return;
    for (const [key, window] of windows) {
      if (time - window.start >= windowMs) windows.delete(key);
    }
    // Still full (many clients at once): drop the oldest windows.
    for (const key of windows.keys()) {
      if (windows.size < maxKeys) break;
      windows.delete(key);
    }
  }
}

/**
 * The client's IP address as Caddy reports it. Caddy replaces any
 * X-Forwarded-For header sent by the client with the address it sees
 * (no trusted proxies are configured), and the app containers are only
 * reachable through Caddy, so the header can't be faked from outside.
 * Without a proxy (local `bun run dev`) Next.js fills in the socket address,
 * so every local request shares one key. "unknown" only appears when the
 * header is missing entirely (as in unit tests).
 */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const last = forwarded?.split(",").at(-1)?.trim();
  return last || "unknown";
}
