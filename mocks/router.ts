import { vi } from "vitest";

/**
 * The router that useRouter() returns in tests (next/navigation is mocked in
 * vitest.setup.ts; the real one needs a running Next.js app).
 */
export const router = {
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
  forward: vi.fn(),
  refresh: vi.fn(),
  prefetch: vi.fn(),
};
