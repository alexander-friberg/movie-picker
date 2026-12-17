import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Activity } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { router } from "@/mocks/router";
import type { Movie } from "@/lib/schemas/movie";
import { PickResult } from "./pick-result";

function movie(
  id: number,
  title: string,
  year: number | null,
  genres: string[],
  posterPath: string | null = null,
): Movie {
  return { id, title, year, genres, overview: "", posterPath, rating: 7 };
}

const paddington = movie(
  346648,
  "Paddington 2",
  2017,
  ["Family", "Comedy"],
  "/paddington.jpg",
);
const knivesOut = movie(546554, "Knives Out", 2019, ["Mystery"]);
const martian = movie(286217, "The Martian", 2015, ["Drama"]);

function saveResult(picked: Movie, list: Movie[], reason = "Warm and funny.") {
  sessionStorage.setItem(
    "movie-picker:result",
    JSON.stringify({ movie: picked, reason, list }),
  );
}

describe("PickResult", () => {
  afterEach(() => {
    sessionStorage.clear();
  });

  it("shows the picked movie, its details, the reason and the poster", () => {
    saveResult(paddington, [knivesOut, paddington, martian]);

    render(<PickResult />);

    expect(screen.getByText("The AI picked")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Paddington 2" }),
    ).toBeInTheDocument();
    expect(screen.getByText("2017 · Family, Comedy")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Why" })).toBeInTheDocument();
    expect(screen.getByText("Warm and funny.")).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Poster for Paddington 2" }),
    ).toHaveAttribute("src", "https://image.tmdb.org/t/p/w500/paddington.jpg");
  });

  it("lists the other movies from the list, without the picked one", () => {
    saveResult(paddington, [knivesOut, paddington, martian]);

    render(<PickResult />);

    const others = screen.getByRole("list");
    expect(
      within(others)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Knives Out 2019", "The Martian 2015"]);
  });

  it("shows the placeholder when the poster fails to load", () => {
    saveResult(paddington, [knivesOut, paddington]);

    render(<PickResult />);
    fireEvent.error(
      screen.getByRole("img", { name: "Poster for Paddington 2" }),
    );

    expect(screen.getByText("No poster")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("tries the poster again when the page is shown again", () => {
    saveResult(paddington, [knivesOut, paddington]);
    const page = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <PickResult />
      </Activity>
    );
    const { rerender } = render(page("visible"));
    fireEvent.error(
      screen.getByRole("img", { name: "Poster for Paddington 2" }),
    );

    rerender(page("hidden"));
    rerender(page("visible"));

    expect(
      screen.getByRole("img", { name: "Poster for Paddington 2" }),
    ).toBeInTheDocument();
  });

  it("shows a placeholder without a poster and leaves out a missing year and genres", () => {
    const unknown = movie(1, "Untitled", null, []);
    saveResult(unknown, [unknown, knivesOut]);

    render(<PickResult />);

    expect(screen.getByText("No poster")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByText("·", { exact: false })).not.toBeInTheDocument();
  });

  it("links Change the list back to the pick screen and keeps the list", () => {
    sessionStorage.setItem(
      "movie-picker:list",
      JSON.stringify([knivesOut, paddington]),
    );
    saveResult(paddington, [knivesOut, paddington]);

    render(<PickResult />);

    expect(
      screen.getByRole("link", { name: "Change the list" }),
    ).toHaveAttribute("href", "/");
    expect(sessionStorage.getItem("movie-picker:list")).not.toBeNull();
  });

  it("clears the list and the pick on New list, then goes to the pick screen", async () => {
    sessionStorage.setItem(
      "movie-picker:list",
      JSON.stringify([knivesOut, paddington]),
    );
    saveResult(paddington, [knivesOut, paddington]);
    const user = userEvent.setup();
    render(<PickResult />);

    await user.click(screen.getByRole("button", { name: "New list" }));

    expect(sessionStorage.getItem("movie-picker:list")).toBe("[]");
    expect(sessionStorage.getItem("movie-picker:result")).toBeNull();
    expect(router.push).toHaveBeenCalledWith("/");
    expect(router.replace).not.toHaveBeenCalled();
  });

  it.each([
    ["nothing is saved", null],
    ["the saved pick is not valid", JSON.stringify({ movie: { id: 1 } })],
  ])("goes back to the pick screen when %s", (_case, raw) => {
    if (raw !== null) sessionStorage.setItem("movie-picker:result", raw);

    render(<PickResult />);

    expect(router.replace).toHaveBeenCalledWith("/");
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  });

  it("moves focus to the picked movie's title", () => {
    saveResult(paddington, [knivesOut, paddington]);

    render(<PickResult />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Paddington 2" }),
    ).toHaveFocus();
  });

  // Next.js keeps /result mounted but hidden after "New list" (React
  // <Activity>); Back shows it again, now with nothing saved.
  it("goes to the pick screen when shown again after New list", async () => {
    saveResult(paddington, [knivesOut, paddington]);
    const user = userEvent.setup();
    const page = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <PickResult />
      </Activity>
    );
    const { rerender } = render(page("visible"));
    await user.click(screen.getByRole("button", { name: "New list" }));
    expect(router.replace).not.toHaveBeenCalled();

    rerender(page("hidden"));
    rerender(page("visible"));

    expect(router.replace).toHaveBeenCalledWith("/");
  });
});
