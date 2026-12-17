import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Movie } from "@/lib/schemas/movie";

const KEY = "movie-picker:result";

function movie(id: number): Movie {
  return {
    id,
    title: `Movie ${id}`,
    year: 2016,
    genres: [],
    overview: "",
    posterPath: null,
    rating: 7,
  };
}

/** A fresh copy of the store module: it keeps some state between calls. */
async function freshStore() {
  vi.resetModules();
  return import("./pick-result");
}

describe("pick result store", () => {
  afterEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("is null when nothing was picked", async () => {
    const { useSavedPick } = await freshStore();

    const { result } = renderHook(() => useSavedPick());

    expect(result.current).toBeNull();
  });

  it("saves a pick with the list it was made from, and tells readers", async () => {
    const { savePick, useSavedPick } = await freshStore();
    const { result } = renderHook(() => useSavedPick());

    act(() => savePick(movie(2), "Because.", [movie(1), movie(2)]));

    const saved = {
      movie: movie(2),
      reason: "Because.",
      list: [movie(1), movie(2)],
    };
    expect(result.current).toEqual(saved);
    expect(JSON.parse(sessionStorage.getItem(KEY) ?? "null")).toEqual(saved);
  });

  it("restores a pick saved earlier in the session (after a reload)", async () => {
    sessionStorage.setItem(
      KEY,
      JSON.stringify({ movie: movie(1), reason: "Yes.", list: [movie(1)] }),
    );
    const { useSavedPick } = await freshStore();

    const { result } = renderHook(() => useSavedPick());

    expect(result.current?.movie.id).toBe(1);
  });

  it("clears the pick", async () => {
    const { clearPick, savePick, useSavedPick } = await freshStore();
    const { result } = renderHook(() => useSavedPick());
    act(() => savePick(movie(1), "Yes.", [movie(1)]));

    act(() => clearPick());

    expect(result.current).toBeNull();
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it.each([
    ["not JSON", "{oops"],
    ["missing the reason", JSON.stringify({ movie: movie(1), list: [] })],
    [
      "an invalid movie",
      JSON.stringify({ movie: { id: 1 }, reason: "x", list: [] }),
    ],
  ])("ignores saved data that is %s", async (_case, raw) => {
    sessionStorage.setItem(KEY, raw);
    const { useSavedPick } = await freshStore();

    const { result } = renderHook(() => useSavedPick());

    expect(result.current).toBeNull();
  });

  it("keeps the pick in memory when sessionStorage can't be written", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    });
    const { savePick, useSavedPick } = await freshStore();
    const { result } = renderHook(() => useSavedPick());

    act(() => savePick(movie(1), "Yes.", [movie(1)]));

    expect(result.current?.movie.id).toBe(1);
  });
});
