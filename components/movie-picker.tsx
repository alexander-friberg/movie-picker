"use client";

import { LIST_MAX } from "@/lib/schemas/list";
import { addMovie, useTonightList } from "@/lib/tonight-list";
import { MovieSearch } from "./movie-search";
import { TonightList } from "./tonight-list";

/** The two columns of the pick screen: search and tonight's list. */
export function MoviePicker() {
  const list = useTonightList();

  return (
    <div className="grid gap-12 wide:grid-cols-2">
      <section>
        <MovieSearch
          isOnList={(id) => list.some((movie) => movie.id === id)}
          listFull={list.length >= LIST_MAX}
          onAdd={addMovie}
        />
      </section>

      {/* T17 adds the "Pick for us" button under the list. */}
      <section>
        <TonightList list={list} />
      </section>
    </div>
  );
}
