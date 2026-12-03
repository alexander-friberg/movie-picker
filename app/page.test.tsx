import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Home from "./page";

describe("Home", () => {
  it("shows the pick-screen headline as the main heading", () => {
    render(<Home />);

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Can't agree on what movie to watch?",
      }),
    ).toBeInTheDocument();
  });

  it("links the app name to the home page", () => {
    render(<Home />);

    expect(screen.getByRole("link", { name: "Movie Picker" })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("does not show a back link on the home page", () => {
    render(<Home />);

    expect(
      screen.queryByRole("link", { name: "Back to the list" }),
    ).not.toBeInTheDocument();
  });
});
