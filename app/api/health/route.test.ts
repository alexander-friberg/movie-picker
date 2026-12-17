// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

// connection() only works inside a real Next.js request.
vi.mock("next/server", () => ({ connection: vi.fn(async () => undefined) }));

describe("GET /api/health", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('reports ok with version "dev" when no version is set', async () => {
    vi.stubEnv("APP_VERSION", "");

    const response = await GET();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      status: "ok",
      version: "dev",
    });
  });

  it("reports the commit SHA the image was built from", async () => {
    vi.stubEnv("APP_VERSION", "3f2a9c1");

    const response = await GET();

    await expect(response.json()).resolves.toEqual({
      status: "ok",
      version: "3f2a9c1",
    });
  });
});
