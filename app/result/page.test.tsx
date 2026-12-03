import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ResultPage from "./page";

describe("ResultPage", () => {
  it("has a main heading for the picked movie", () => {
    render(<ResultPage />);

    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  });

  it("links back to the list on the home page", () => {
    render(<ResultPage />);

    expect(
      screen.getByRole("link", { name: "Back to the list" }),
    ).toHaveAttribute("href", "/");
  });
});
