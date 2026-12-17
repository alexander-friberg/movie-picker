import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { server } from "@/mocks/server";
import type { Movie } from "@/lib/schemas/movie";
import { MovieSearch } from "./movie-search";

function movie(id: number, title: string, year: number | null = 2016): Movie {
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

const arrival = movie(329865, "Arrival", 2016);
const martian = movie(286217, "The Martian", 2015);
const parasite = movie(496243, "Parasite", 2019);

type Reply = (q: string) => Response | Promise<Response>;

/** Mocks /api/search and returns a spy that records every query. */
function searchReplies(
  reply: Reply = () =>
    HttpResponse.json({ results: [martian, arrival, parasite] }),
) {
  const queries = vi.fn<(q: string) => void>();
  server.use(
    http.get("*/api/search", ({ request }) => {
      const q = new URL(request.url).searchParams.get("q") ?? "";
      queries(q);
      return reply(q);
    }),
  );
  return queries;
}

function renderSearch(props: Partial<Parameters<typeof MovieSearch>[0]> = {}) {
  const onAdd = vi.fn<(movie: Movie) => void>();
  render(
    <MovieSearch
      isOnList={() => false}
      listFull={false}
      onAdd={onAdd}
      {...props}
    />,
  );
  return { onAdd, input: screen.getByRole("combobox", { name: "Search" }) };
}

/** user-event driven by fake timers, for tests about timing. */
function setupWithFakeTimers() {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  return userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
}

async function advance(ms: number) {
  await act(() => vi.advanceTimersByTimeAsync(ms));
}

const optionNames = () =>
  screen
    .getAllByRole("option")
    .map((option) => option.getAttribute("aria-label"));

describe("MovieSearch", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("shows suggestions with title and year after typing two characters", async () => {
    searchReplies();
    const user = userEvent.setup();
    const { input } = renderSearch();

    await user.type(input, "ar");

    expect(
      await screen.findByRole("option", { name: "The Martian, 2015, add" }),
    ).toHaveTextContent("The Martian 2015Add");
    expect(optionNames()).toEqual([
      "The Martian, 2015, add",
      "Arrival, 2016, add",
      "Parasite, 2019, add",
    ]);
    expect(input).toHaveAttribute("aria-expanded", "true");
  });

  it("announces how many movies were found", async () => {
    searchReplies();
    const user = userEvent.setup();
    const { input } = renderSearch();

    await user.type(input, "ar");

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("3 movies found."),
    );
  });

  it("leaves out the year when TMDB has none", async () => {
    searchReplies(() =>
      HttpResponse.json({ results: [movie(1, "Untitled", null)] }),
    );
    const user = userEvent.setup();
    const { input } = renderSearch();

    await user.type(input, "un");

    expect(
      await screen.findByRole("option", { name: "Untitled, add" }),
    ).toBeInTheDocument();
  });

  it("does not search with fewer than two characters", async () => {
    const queries = searchReplies();
    const user = setupWithFakeTimers();
    const { input } = renderSearch();

    await user.type(input, " a ");
    await advance(1000);

    expect(queries).not.toHaveBeenCalled();
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
  });

  it("waits until typing stops and sends one request with the trimmed text", async () => {
    const queries = searchReplies();
    const user = setupWithFakeTimers();
    const { input } = renderSearch();

    await user.type(input, "  paddington ");
    // shouldAdvanceTime lets a few real milliseconds pass too, so check with
    // a margin on both sides of the 300 ms debounce.
    await advance(200);
    expect(queries).not.toHaveBeenCalled();

    await advance(200);
    await screen.findAllByRole("option");
    expect(queries).toHaveBeenCalledTimes(1);
    expect(queries).toHaveBeenCalledWith("paddington");
  });

  it("never lets a slow answer to an older query replace a newer one", async () => {
    searchReplies(async (q) => {
      if (q === "ar") {
        await delay(1000);
        return HttpResponse.json({ results: [martian] });
      }
      return HttpResponse.json({ results: [arrival] });
    });
    const user = setupWithFakeTimers();
    const { input } = renderSearch();

    await user.type(input, "ar");
    await advance(300); // "ar" is sent and is slow
    await user.type(input, "r");
    await advance(300); // "arr" is sent and answers at once
    await advance(1000); // the old "ar" answer would arrive now

    expect(optionNames()).toEqual(["Arrival, 2016, add"]);
  });

  it("keeps the previous suggestions visible while the next search runs", async () => {
    searchReplies(async (q) => {
      if (q === "arr") await delay(1000);
      return HttpResponse.json({
        results: q === "ar" ? [martian, arrival] : [arrival],
      });
    });
    const user = setupWithFakeTimers();
    const { input } = renderSearch();
    await user.type(input, "ar");
    await advance(300);
    await screen.findAllByRole("option");

    await user.type(input, "r");
    await advance(300);

    expect(screen.getByRole("status")).toHaveTextContent("Searching…");
    expect(screen.getAllByRole("option")).toHaveLength(2);

    await advance(1000);
    expect(optionNames()).toEqual(["Arrival, 2016, add"]);
  });

  it("hides the suggestions when the text gets shorter than two characters", async () => {
    searchReplies();
    const user = userEvent.setup();
    const { input } = renderSearch();
    await user.type(input, "ar");
    await screen.findAllByRole("option");

    await user.type(input, "{Backspace}");

    expect(screen.queryByRole("option")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("");
  });

  it("adds the movie highlighted with the arrow keys when Enter is pressed", async () => {
    searchReplies();
    const user = userEvent.setup();
    const { input, onAdd } = renderSearch();
    await user.type(input, "ar");
    await screen.findAllByRole("option");

    await user.keyboard("{ArrowDown}{ArrowDown}");

    const arrivalOption = screen.getByRole("option", { name: /^Arrival/ });
    expect(arrivalOption).toHaveAttribute("aria-selected", "true");
    expect(input).toHaveAttribute("aria-activedescendant", arrivalOption.id);

    await user.keyboard("{Enter}");

    expect(onAdd).toHaveBeenCalledWith(arrival);
  });

  it("wraps around from the first suggestion to the last with the up arrow", async () => {
    searchReplies();
    const user = userEvent.setup();
    const { input } = renderSearch();
    await user.type(input, "ar");
    await screen.findAllByRole("option");

    await user.keyboard("{ArrowDown}{ArrowUp}");

    expect(screen.getByRole("option", { name: /^Parasite/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("closes the suggestions with Escape", async () => {
    searchReplies();
    const user = userEvent.setup();
    const { input } = renderSearch();
    await user.type(input, "ar");
    await screen.findAllByRole("option");

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(input).toHaveAttribute("aria-expanded", "false");
  });

  it("closes the suggestions when focus leaves the input", async () => {
    searchReplies();
    const user = userEvent.setup();
    const { input } = renderSearch();
    await user.type(input, "ar");
    await screen.findAllByRole("option");

    await user.tab();

    expect(input).toHaveAttribute("aria-expanded", "false");
  });

  it("adds a movie when its row is clicked and keeps focus in the input", async () => {
    searchReplies();
    const user = userEvent.setup();
    const { input, onAdd } = renderSearch();
    await user.type(input, "ar");

    await user.click(await screen.findByRole("option", { name: /^Parasite/ }));

    expect(onAdd).toHaveBeenCalledWith(parasite);
    expect(input).toHaveFocus();
  });

  it('shows "On the list" for a movie already added and does not add it again', async () => {
    searchReplies();
    const user = userEvent.setup();
    const { input, onAdd } = renderSearch({
      isOnList: (id) => id === martian.id,
    });
    await user.type(input, "ar");

    const martianOption = await screen.findByRole("option", {
      name: "The Martian, 2015, on the list",
    });
    expect(martianOption).toHaveTextContent("On the list");
    expect(martianOption).toHaveAttribute("aria-disabled", "true");

    await user.keyboard("{ArrowDown}{Enter}");
    await user.click(martianOption);

    expect(onAdd).not.toHaveBeenCalled();
  });

  it("does not add anything when the list is full", async () => {
    searchReplies();
    const user = userEvent.setup();
    const { input, onAdd } = renderSearch({ listFull: true });
    await user.type(input, "ar");

    const arrivalOption = await screen.findByRole("option", {
      name: "Arrival, 2016, list is full",
    });
    expect(arrivalOption).toHaveTextContent("List is full");

    await user.click(arrivalOption);

    expect(onAdd).not.toHaveBeenCalled();
  });

  it("says so when no movies match", async () => {
    searchReplies(() => HttpResponse.json({ results: [] }));
    const user = userEvent.setup();
    const { input } = renderSearch();

    await user.type(input, "zzzz");

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("No movies found."),
    );
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
  });

  it("shows the API's error message", async () => {
    searchReplies(() =>
      HttpResponse.json(
        { error: "Too many searches. Please wait a few seconds." },
        { status: 429 },
      ),
    );
    const user = userEvent.setup();
    const { input } = renderSearch();

    await user.type(input, "ar");

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Too many searches. Please wait a few seconds.",
      ),
    );
  });

  it("shows a general error when the answer is not a search result", async () => {
    searchReplies(() => HttpResponse.json({ nope: true }));
    const user = userEvent.setup();
    const { input } = renderSearch();

    await user.type(input, "ar");

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Movie search is not working right now. Please try again in a moment.",
      ),
    );
  });

  it("shows a general error when the server answers with a non-JSON error page", async () => {
    searchReplies(() => new HttpResponse("Bad gateway", { status: 502 }));
    const user = userEvent.setup();
    const { input } = renderSearch();

    await user.type(input, "ar");

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Movie search is not working right now. Please try again in a moment.",
      ),
    );
  });

  it("says the user is offline when the request fails without a connection", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    searchReplies(() => HttpResponse.error());
    const user = userEvent.setup();
    const { input } = renderSearch();

    await user.type(input, "ar");

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "You seem to be offline. Check your connection and try again.",
      ),
    );
  });

  it("runs the same search again with Try again after an error", async () => {
    let fail = true;
    const queries = searchReplies(() =>
      fail
        ? HttpResponse.json({ error: "Movie search is busy." }, { status: 503 })
        : HttpResponse.json({ results: [arrival] }),
    );
    const user = userEvent.setup();
    const { input } = renderSearch();

    await user.type(input, "ar");
    const retry = await screen.findByRole("button", { name: "Try again" });
    fail = false;
    await user.click(retry);

    expect(
      await screen.findByRole("option", { name: "Arrival, 2016, add" }),
    ).toBeInTheDocument();
    expect(queries.mock.calls).toEqual([["ar"], ["ar"]]);
    expect(input).toHaveFocus();
    expect(
      screen.queryByRole("button", { name: "Try again" }),
    ).not.toBeInTheDocument();
  });

  it("does not offer Try again when the search worked", async () => {
    searchReplies();
    const user = userEvent.setup();
    const { input } = renderSearch();

    await user.type(input, "ar");

    await screen.findAllByRole("option");
    expect(
      screen.queryByRole("button", { name: "Try again" }),
    ).not.toBeInTheDocument();
  });
});
