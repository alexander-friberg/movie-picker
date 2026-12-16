import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import { server } from "@/mocks/server";
import { MoviePicker } from "./movie-picker";

const arrival = {
  id: 329865,
  title: "Arrival",
  year: 2016,
  genres: ["Drama"],
  overview: "",
  posterPath: null,
  rating: 7.6,
};

describe("MoviePicker", () => {
  afterEach(() => {
    sessionStorage.clear();
  });

  it("marks an added movie as on the list and counts it", async () => {
    server.use(
      http.get("*/api/search", () => HttpResponse.json({ results: [arrival] })),
    );
    const user = userEvent.setup();
    render(<MoviePicker />);
    expect(screen.getByText("0 of 10")).toBeInTheDocument();

    await user.type(screen.getByRole("combobox", { name: "Search" }), "ar");
    await user.click(
      await screen.findByRole("option", { name: "Arrival, 2016, add" }),
    );

    expect(screen.getByText("1 of 10")).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Arrival, 2016, on the list" }),
    ).toBeInTheDocument();
  });
});
