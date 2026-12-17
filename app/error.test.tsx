import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import ErrorPage from "./error";

// app/global-error.tsx renders its own <html> and <body>, which can't be
// mounted inside Testing Library's container; `bun run build` checks it.
describe("app/error", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows the header and the crash screen, and Try again calls retry", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const retry = vi.fn();
    const user = userEvent.setup();
    render(<ErrorPage error={new Error("boom")} retry={retry} />);

    expect(
      screen.getByRole("link", { name: "Movie Picker" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(retry).toHaveBeenCalledOnce();
  });
});
