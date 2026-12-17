import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CrashScreen } from "./crash-screen";

describe("CrashScreen", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("explains what happened, focuses the message and links back to the list", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    render(<CrashScreen error={new Error("boom")} retry={() => {}} />);

    const heading = screen.getByRole("heading", {
      level: 1,
      name: "Something went wrong.",
    });
    expect(heading).toHaveFocus();
    expect(
      screen.getByRole("link", { name: "Back to the list" }),
    ).toHaveAttribute("href", "/");
  });

  it("tries again when Try again is pressed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const retry = vi.fn();
    const user = userEvent.setup();
    render(<CrashScreen error={new Error("boom")} retry={retry} />);

    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(retry).toHaveBeenCalledOnce();
  });

  it("logs the error to the browser console", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = new Error("boom");

    render(<CrashScreen error={error} retry={() => {}} />);

    expect(log).toHaveBeenCalledWith(error);
  });
});
