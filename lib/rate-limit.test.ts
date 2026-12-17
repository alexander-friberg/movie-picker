// @vitest-environment node
import { describe, expect, it } from "vitest";
import { clientIp, createRateLimiter } from "./rate-limit";

function fakeClock(start = 0) {
  let time = start;
  return {
    now: () => time,
    advance: (ms: number) => {
      time += ms;
    },
  };
}

describe("createRateLimiter", () => {
  it("allows up to the limit within a window and blocks the next request", () => {
    const clock = fakeClock();
    const isAllowed = createRateLimiter({
      limit: 3,
      windowMs: 10_000,
      now: clock.now,
    });

    expect([isAllowed("a"), isAllowed("a"), isAllowed("a")]).toEqual([
      { allowed: true },
      { allowed: true },
      { allowed: true },
    ]);
    expect(isAllowed("a")).toEqual({ allowed: false, retryAfterSeconds: 10 });
  });

  it("says how many whole seconds are left until the window ends", () => {
    const clock = fakeClock();
    const isAllowed = createRateLimiter({
      limit: 1,
      windowMs: 10_000,
      now: clock.now,
    });
    isAllowed("a");

    clock.advance(7_200);

    expect(isAllowed("a")).toEqual({ allowed: false, retryAfterSeconds: 3 });
  });

  it("allows requests again once the window has passed", () => {
    const clock = fakeClock();
    const isAllowed = createRateLimiter({
      limit: 1,
      windowMs: 10_000,
      now: clock.now,
    });
    isAllowed("a");
    expect(isAllowed("a").allowed).toBe(false);

    clock.advance(10_000);

    expect(isAllowed("a")).toEqual({ allowed: true });
  });

  it("counts each key separately", () => {
    const clock = fakeClock();
    const isAllowed = createRateLimiter({
      limit: 1,
      windowMs: 10_000,
      now: clock.now,
    });

    expect(isAllowed("a").allowed).toBe(true);
    expect(isAllowed("b").allowed).toBe(true);
    expect(isAllowed("a").allowed).toBe(false);
  });

  it("drops the oldest key when it holds the most keys allowed", () => {
    const clock = fakeClock();
    const isAllowed = createRateLimiter({
      limit: 1,
      windowMs: 10_000,
      maxKeys: 2,
      now: clock.now,
    });
    isAllowed("a");
    isAllowed("b");

    isAllowed("c"); // no room: "a" is dropped

    expect(isAllowed("a").allowed).toBe(true); // a fresh window
    expect(isAllowed("c").allowed).toBe(false); // still counted
  });
});

it("drops expired windows before live ones when it needs room", () => {
  const clock = fakeClock();
  const isAllowed = createRateLimiter({
    limit: 1,
    windowMs: 10_000,
    maxKeys: 2,
    now: clock.now,
  });
  isAllowed("old");
  clock.advance(6_000);
  isAllowed("live");
  clock.advance(5_000); // "old" has expired, "live" has not

  isAllowed("new"); // no room: the expired "old" goes, "live" stays

  expect(isAllowed("live").allowed).toBe(false); // still counted
});

describe("clientIp", () => {
  const request = (headers: Record<string, string>) =>
    new Request("http://localhost/api/search", { headers });

  it("uses the address Caddy puts in X-Forwarded-For", () => {
    expect(clientIp(request({ "x-forwarded-for": "198.51.100.7" }))).toBe(
      "198.51.100.7",
    );
  });

  it("uses the last address when there are several", () => {
    expect(
      clientIp(request({ "x-forwarded-for": "10.0.0.1, 198.51.100.7" })),
    ).toBe("198.51.100.7");
  });

  it('falls back to "unknown" without the header', () => {
    expect(clientIp(request({}))).toBe("unknown");
  });
});
