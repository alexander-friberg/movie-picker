import { afterEach, describe, expect, it, vi } from "vitest";
import { networkMessage, OFFLINE } from "./network-error";

describe("networkMessage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("says the user is offline when the browser has no connection", () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);

    expect(networkMessage("General.")).toBe(OFFLINE);
  });

  it("gives the general message when the browser is online", () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);

    expect(networkMessage("General.")).toBe("General.");
  });
});
