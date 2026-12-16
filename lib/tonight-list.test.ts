import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Movie } from "@/lib/schemas/movie";

const KEY = "movie-picker:list";

function movie(id: number, title = `Movie ${id}`): Movie {
  return {
    id,
    title,
    year: 2016,
    genres: ["Drama"],
    overview: "",
    posterPath: null,
    rating: 7,
  };
}

/** A fresh copy of the store module: it keeps some state between calls. */
async function freshStore() {
  vi.resetModules();
  return import("./tonight-list");
}

function stored(): unknown {
  const raw = sessionStorage.getItem(KEY);
  return raw === null ? null : JSON.parse(raw);
}

describe("tonight's list store", () => {
  afterEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("starts empty", async () => {
    const { useTonightList } = await freshStore();

    const { result } = renderHook(() => useTonightList());

    expect(result.current).toEqual([]);
  });

  it("adds movies in order and saves them in sessionStorage", async () => {
    const { addMovie, useTonightList } = await freshStore();
    const { result } = renderHook(() => useTonightList());

    act(() => {
      addMovie(movie(1));
      addMovie(movie(2));
    });

    expect(result.current.map((m) => m.id)).toEqual([1, 2]);
    expect(stored()).toEqual([movie(1), movie(2)]);
  });

  it("does not add a movie that is already on the list", async () => {
    const { addMovie, useTonightList } = await freshStore();
    const { result } = renderHook(() => useTonightList());

    act(() => {
      addMovie(movie(1));
      addMovie(movie(1));
    });

    expect(result.current).toHaveLength(1);
  });

  it("holds at most 10 movies", async () => {
    const { addMovie, useTonightList } = await freshStore();
    const { result } = renderHook(() => useTonightList());

    act(() => {
      for (let id = 1; id <= 11; id++) addMovie(movie(id));
    });

    expect(result.current.map((m) => m.id)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
  });

  it("removes a movie and keeps the order of the rest", async () => {
    const { addMovie, removeMovie, useTonightList } = await freshStore();
    const { result } = renderHook(() => useTonightList());
    act(() => {
      [1, 2, 3].forEach((id) => addMovie(movie(id)));
    });

    act(() => removeMovie(2));

    expect(result.current.map((m) => m.id)).toEqual([1, 3]);
    expect(stored()).toEqual([movie(1), movie(3)]);
  });

  it("clears the list", async () => {
    const { addMovie, clearList, useTonightList } = await freshStore();
    const { result } = renderHook(() => useTonightList());
    act(() => addMovie(movie(1)));

    act(() => clearList());

    expect(result.current).toEqual([]);
    expect(stored()).toEqual([]);
  });

  it("restores a list saved earlier in the session (after a reload)", async () => {
    sessionStorage.setItem(KEY, JSON.stringify([movie(7), movie(8)]));
    const { useTonightList } = await freshStore();

    const { result } = renderHook(() => useTonightList());

    expect(result.current.map((m) => m.id)).toEqual([7, 8]);
  });

  it("returns the same array until the list changes", async () => {
    sessionStorage.setItem(KEY, JSON.stringify([movie(7)]));
    const { useTonightList } = await freshStore();
    const { result, rerender } = renderHook(() => useTonightList());
    const first = result.current;

    rerender();

    expect(result.current).toBe(first);
  });

  it.each([
    ["not JSON", "{oops"],
    ["not a list", JSON.stringify({ id: 1 })],
    ["a movie with missing fields", JSON.stringify([{ id: 1 }])],
    [
      "more than 10 movies",
      JSON.stringify(Array.from({ length: 11 }, (_, i) => movie(i + 1))),
    ],
  ])("ignores saved data that is %s", async (_case, raw) => {
    sessionStorage.setItem(KEY, raw);
    const { useTonightList } = await freshStore();

    const { result } = renderHook(() => useTonightList());

    expect(result.current).toEqual([]);
  });

  it("keeps working in memory when sessionStorage can't be written", async () => {
    sessionStorage.setItem(KEY, JSON.stringify([movie(9)]));
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    });
    const { addMovie, useTonightList } = await freshStore();
    const { result } = renderHook(() => useTonightList());

    act(() => {
      addMovie(movie(1));
      addMovie(movie(2));
    });

    expect(result.current.map((m) => m.id)).toEqual([9, 1, 2]);
    // The older saved copy is gone, so it can't come back after a reload.
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it("reports whether a movie was removed", async () => {
    const { addMovie, removeMovie } = await freshStore();
    addMovie(movie(1));

    expect(removeMovie(1)).toBe(true);
    expect(removeMovie(1)).toBe(false);
  });
});
