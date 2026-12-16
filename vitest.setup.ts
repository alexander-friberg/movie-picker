import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, vi } from "vitest";
import { router } from "@/mocks/router";
import { server } from "@/mocks/server";

// useRouter() needs a running Next.js app; tests get the mock router instead.
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => router,
}));

// Any request without an MSW handler fails the test: tests never reach the network.
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
  for (const fn of Object.values(router)) fn.mockReset();
});
afterAll(() => server.close());
