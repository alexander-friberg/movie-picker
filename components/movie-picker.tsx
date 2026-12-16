"use client";

import { useState } from "react";
import { LIST_MAX } from "@/lib/schemas/list";
import type { Movie } from "@/lib/schemas/movie";
import { MovieSearch } from "./movie-search";

/**
 * The two columns of the pick screen: search and tonight's list. The list
 * lives in memory for now; T15 adds its rows, removing and sessionStorage.
 */
export function MoviePicker() {
  const [list, setList] = useState<Movie[]>([]);

  function add(movie: Movie) {
    setList((current) =>
      current.length >= LIST_MAX || current.some((m) => m.id === movie.id)
        ? current
        : [...current, movie],
    );
  }

  return (
    <div className="grid gap-12 wide:grid-cols-2">
      <section>
        <MovieSearch
          isOnList={(id) => list.some((movie) => movie.id === id)}
          listFull={list.length >= LIST_MAX}
          onAdd={add}
        />
      </section>

      {/* Placeholder rows: T15 adds tonight's list and T17 the "Pick for us" button. */}
      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-label text-muted">Tonight&apos;s list</h2>
          <span className="text-label text-muted">
            {list.length} of {LIST_MAX}
          </span>
        </div>
        <div className="h-13 border border-line bg-surface" />
      </section>
    </div>
  );
}
