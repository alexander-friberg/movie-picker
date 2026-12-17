"use client";

import { useEffect, useId, useRef } from "react";
import { LIST_MAX } from "@/lib/schemas/list";
import type { Movie } from "@/lib/schemas/movie";
import { removeMovie } from "@/lib/tonight-list";

type TonightListProps = {
  list: Movie[];
};

/** Tonight's list: numbered rows with a remove button, and the "N of 10" counter. */
export function TonightList({ list }: TonightListProps) {
  const headingId = useId();
  const removeButtons = useRef(new Map<number, HTMLButtonElement>());
  const emptyMessage = useRef<HTMLParagraphElement>(null);
  // After a removal, focus moves to a neighbouring row, or to the empty-state
  // message, so keyboard users don't lose their place when the focused button
  // disappears. (Not the search box: focusing it reopens old suggestions and,
  // on phones, the on-screen keyboard.)
  const focusAfterRemove = useRef<number | "empty" | null>(null);

  useEffect(() => {
    const target = focusAfterRemove.current;
    if (target === null) return;
    focusAfterRemove.current = null;
    if (target === "empty") emptyMessage.current?.focus();
    else removeButtons.current.get(target)?.focus();
  }, [list]);

  function remove(index: number) {
    const movie = list[index];
    if (!movie) return;
    const neighbour = list[index + 1] ?? list[index - 1];
    focusAfterRemove.current = neighbour ? neighbour.id : "empty";
    // Nothing removed (e.g. a double click): no focus move is waiting.
    if (!removeMovie(movie.id)) focusAfterRemove.current = null;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <h2 id={headingId} className="text-label text-muted">
          Tonight&apos;s list
        </h2>
        <span className="text-label text-muted">
          {list.length} of {LIST_MAX}
        </span>
      </div>

      {list.length === 0 ? (
        <p
          ref={emptyMessage}
          tabIndex={-1}
          className="flex min-h-14 items-center border border-line bg-surface px-4 text-body text-muted"
        >
          No movies yet. Search to add some.
        </p>
      ) : (
        // role="list": Safari drops the list role when list-style is none.
        <ol
          role="list"
          aria-labelledby={headingId}
          className="flex flex-col gap-2"
        >
          {list.map((movie, index) => (
            <li
              key={movie.id}
              className="flex min-h-14 items-center gap-4 border border-line bg-surface pl-4 pr-1"
            >
              <span
                aria-hidden="true"
                className="w-5 shrink-0 text-label text-faint"
              >
                {index + 1}
              </span>
              <span className="min-w-0 grow break-words">
                <span className="text-text">{movie.title}</span>
                {movie.year !== null && (
                  <span className="text-muted"> {movie.year}</span>
                )}
              </span>
              <button
                type="button"
                ref={(button) => {
                  if (button) removeButtons.current.set(movie.id, button);
                  else removeButtons.current.delete(movie.id);
                }}
                onClick={() => remove(index)}
                aria-label={`Remove ${movie.title} from the list`}
                className="flex size-11 shrink-0 items-center justify-center text-muted hover:text-text"
              >
                <svg
                  aria-hidden="true"
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                >
                  <path d="M3 3l10 10M13 3 3 13" />
                </svg>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
