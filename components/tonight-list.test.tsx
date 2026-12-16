import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import { server } from "@/mocks/server";
import type { Movie } from "@/lib/schemas/movie";
import { MoviePicker } from "./movie-picker";

const KEY = "movie-picker:list";

function movie(id: number, title: string, year: number | null): Movie {
  return {
    id,
    title,
    year,
    genres: ["Drama"],
    overview: "",
    posterPath: null,
    rating: 7,
  };
}

const paddington = movie(346648, "Paddington 2", 2017);
const knivesOut = movie(546554, "Knives Out", 2019);
const martian = movie(286217, "The Martian", 2015);

function saveList(list: Movie[]) {
  sessionStorage.setItem(KEY, JSON.stringify(list));
}

const list = () => screen.getByRole("list", { name: "Tonight's list" });
const rowTexts = () =>
  within(list())
    .getAllByRole("listitem")
    .map((row) => row.textContent);

// Renders the whole MoviePicker: the list gets its movies from the shared
// store, and adding goes through the search box.
describe("Tonight's list", () => {
  afterEach(() => {
    sessionStorage.clear();
  });

  it("shows an empty state and 0 of 10 when there are no movies", () => {
    render(<MoviePicker />);

    expect(
      screen.getByText("No movies yet. Search to add some."),
    ).toBeInTheDocument();
    expect(screen.getByText("0 of 10")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("restores the list saved in this session, with numbered rows and the count", () => {
    saveList([paddington, knivesOut, martian]);

    render(<MoviePicker />);

    expect(rowTexts()).toEqual([
      "1Paddington 2 2017",
      "2Knives Out 2019",
      "3The Martian 2015",
    ]);
    expect(screen.getByText("3 of 10")).toBeInTheDocument();
  });

  it("leaves out the year when TMDB has none", () => {
    saveList([movie(1, "Untitled", null)]);

    render(<MoviePicker />);

    expect(rowTexts()).toEqual(["1Untitled"]);
  });

  it("removes a movie, renumbers the rest and moves focus to the next row", async () => {
    saveList([paddington, knivesOut, martian]);
    const user = userEvent.setup();
    render(<MoviePicker />);

    await user.click(
      screen.getByRole("button", { name: "Remove Knives Out from the list" }),
    );

    expect(rowTexts()).toEqual(["1Paddington 2 2017", "2The Martian 2015"]);
    expect(screen.getByText("2 of 10")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Remove The Martian from the list" }),
    ).toHaveFocus();
  });

  it("moves focus to the previous row when the last row is removed", async () => {
    saveList([paddington, knivesOut]);
    const user = userEvent.setup();
    render(<MoviePicker />);

    await user.click(
      screen.getByRole("button", { name: "Remove Knives Out from the list" }),
    );

    expect(
      screen.getByRole("button", { name: "Remove Paddington 2 from the list" }),
    ).toHaveFocus();
  });

  it("moves focus to the empty-state message when the list becomes empty", async () => {
    saveList([paddington]);
    const user = userEvent.setup();
    render(<MoviePicker />);

    await user.click(
      screen.getByRole("button", { name: "Remove Paddington 2 from the list" }),
    );

    expect(
      screen.getByText("No movies yet. Search to add some."),
    ).toHaveFocus();
    expect(screen.getByRole("combobox", { name: "Search" })).not.toHaveFocus();
  });

  it("keeps the list after removing and rendering again (as after a reload)", async () => {
    saveList([paddington, knivesOut]);
    const user = userEvent.setup();
    const { unmount } = render(<MoviePicker />);
    await user.click(
      screen.getByRole("button", { name: "Remove Paddington 2 from the list" }),
    );
    unmount();

    render(<MoviePicker />);

    expect(rowTexts()).toEqual(["1Knives Out 2019"]);
  });

  it("adds a movie chosen in the search box as a new last row", async () => {
    saveList([paddington]);
    server.use(
      http.get("*/api/search", () => HttpResponse.json({ results: [martian] })),
    );
    const user = userEvent.setup();
    render(<MoviePicker />);

    await user.type(screen.getByRole("combobox", { name: "Search" }), "ma");
    await user.click(
      await screen.findByRole("option", { name: "The Martian, 2015, add" }),
    );

    expect(rowTexts()).toEqual(["1Paddington 2 2017", "2The Martian 2015"]);
    expect(screen.getByText("2 of 10")).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "The Martian, 2015, on the list" }),
    ).toBeInTheDocument();
  });
});
