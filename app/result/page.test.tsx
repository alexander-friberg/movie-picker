import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import ResultPage from "./page";

const arrival = {
  id: 329865,
  title: "Arrival",
  year: 2016,
  genres: ["Drama"],
  overview: "",
  posterPath: null,
  rating: 7.6,
};

describe("ResultPage", () => {
  afterEach(() => {
    sessionStorage.clear();
  });

  it("has the picked movie as its main heading", () => {
    sessionStorage.setItem(
      "movie-picker:result",
      JSON.stringify({ movie: arrival, reason: "Smart.", list: [arrival] }),
    );

    render(<ResultPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Arrival" }),
    ).toBeInTheDocument();
  });

  it("links back to the list on the home page", () => {
    render(<ResultPage />);

    expect(
      screen.getByRole("link", { name: "Back to the list" }),
    ).toHaveAttribute("href", "/");
  });
});
