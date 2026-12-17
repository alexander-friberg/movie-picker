import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { Activity } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { router } from "@/mocks/router";
import { server } from "@/mocks/server";
import type { Movie } from "@/lib/schemas/movie";
import { PickButton } from "./pick-button";

function movie(id: number, title: string): Movie {
  return {
    id,
    title,
    year: 2019,
    genres: ["Comedy"],
    overview: "",
    posterPath: null,
    rating: 7,
  };
}

const knivesOut = movie(546554, "Knives Out");
const paddington = movie(346648, "Paddington 2");
const list = [knivesOut, paddington];

const button = () =>
  screen.getByRole("button", { name: /Pick for us|Picking/ });

describe("PickButton", () => {
  afterEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it.each([
    ["no movies", []],
    ["one movie", [knivesOut]],
  ])("is disabled with a hint when there is %s", (_case, movies) => {
    render(<PickButton list={movies} />);

    expect(button()).toBeDisabled();
    expect(button()).toHaveAccessibleDescription("Add at least two movies.");
  });

  it("is enabled with two movies, without the hint", () => {
    render(<PickButton list={list} />);

    expect(button()).toBeEnabled();
    expect(
      screen.queryByText("Add at least two movies."),
    ).not.toBeInTheDocument();
  });

  it("sends the list, saves the answer and opens /result", async () => {
    let sent: unknown;
    server.use(
      http.post("*/api/pick", async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ movie: paddington, reason: "Warm." });
      }),
    );
    const user = userEvent.setup();
    render(<PickButton list={list} />);

    await user.click(button());

    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/result"));
    expect(sent).toEqual({ movies: list });
    expect(
      JSON.parse(sessionStorage.getItem("movie-picker:result") ?? "null"),
    ).toEqual({ movie: paddington, reason: "Warm.", list });
  });

  it("is disabled and says Picking… while waiting for the AI", async () => {
    server.use(
      http.post("*/api/pick", async () => {
        await delay("infinite");
        return HttpResponse.json({});
      }),
    );
    const user = userEvent.setup();
    render(<PickButton list={list} />);

    await user.click(button());

    expect(button()).toHaveTextContent("Picking…");
    expect(button()).toBeDisabled();
    expect(button()).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Picking a movie…");
  });

  it("shows the API's message and stays on the page when the pick fails", async () => {
    server.use(
      http.post("*/api/pick", () =>
        HttpResponse.json(
          { error: "The AI is busy right now. Please try again in a minute." },
          { status: 503 },
        ),
      ),
    );
    const user = userEvent.setup();
    render(<PickButton list={list} />);

    await user.click(button());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The AI is busy right now. Please try again in a minute.",
    );
    expect(button()).toBeEnabled();
    expect(router.push).not.toHaveBeenCalled();
    expect(sessionStorage.getItem("movie-picker:result")).toBeNull();
  });

  it.each([
    ["the request fails", () => HttpResponse.error()],
    ["the answer is not in the expected shape", () => HttpResponse.json({})],
    [
      "an error answer has no message",
      () => new HttpResponse("Bad gateway", { status: 502 }),
    ],
  ])("shows a general message when %s", async (_case, reply) => {
    server.use(http.post("*/api/pick", reply));
    const user = userEvent.setup();
    render(<PickButton list={list} />);

    await user.click(button());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong. Please try again.",
    );
    expect(router.push).not.toHaveBeenCalled();
  });

  it("says the user is offline when the request fails without a connection", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    server.use(http.post("*/api/pick", () => HttpResponse.error()));
    const user = userEvent.setup();
    render(<PickButton list={list} />);

    await user.click(button());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You seem to be offline. Check your connection and try again.",
    );
    expect(button()).toBeEnabled();
  });

  // Next.js keeps the pick screen mounted but hidden while /result is open
  // (React <Activity>); coming back must not show the old state.
  it.each([
    [
      "Picking… after a pick",
      () => HttpResponse.json({ movie: paddington, reason: "Warm." }),
    ],
    [
      "an old error message",
      () => HttpResponse.json({ error: "The AI is busy." }, { status: 503 }),
    ],
  ])("does not show %s when the page is shown again", async (_case, reply) => {
    server.use(http.post("*/api/pick", reply));
    const user = userEvent.setup();
    const page = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <PickButton list={list} />
      </Activity>
    );
    const { rerender } = render(page("visible"));
    await user.click(button());
    await waitFor(() =>
      expect(
        router.push.mock.calls.length > 0 || screen.queryByRole("alert"),
      ).toBeTruthy(),
    );

    rerender(page("hidden"));
    rerender(page("visible"));

    expect(button()).toHaveTextContent("Pick for us");
    expect(button()).toBeEnabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
