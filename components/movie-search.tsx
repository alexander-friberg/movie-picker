"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { z } from "zod";
import { networkMessage } from "@/lib/network-error";
import { movieSchema, type Movie } from "@/lib/schemas/movie";
import { SEARCH_MIN_LENGTH } from "@/lib/schemas/search";

const DEBOUNCE_MS = 300;
const FAILED =
  "Movie search is not working right now. Please try again in a moment.";

// The app's own API is a boundary too: check what comes back.
const resultsSchema = z.object({ results: z.array(movieSchema) });
const errorSchema = z.object({ error: z.string() });

/**
 * `results` are the last results that arrived. They stay visible while the
 * next search runs, so the list doesn't collapse on every keystroke.
 */
type SearchState = {
  status: "idle" | "loading" | "done" | "error";
  results: Movie[];
  error?: string;
};

type MovieSearchProps = {
  isOnList: (id: number) => boolean;
  listFull: boolean;
  onAdd: (movie: Movie) => void;
};

/**
 * Search box with TMDB suggestions (WAI-ARIA combobox pattern): focus stays
 * in the input, arrow keys move through the suggestions, Enter adds the
 * highlighted movie, Escape closes the list. Clicking a row adds it too.
 */
export function MovieSearch({ isOnList, listFull, onAdd }: MovieSearchProps) {
  const id = useId();
  const inputId = `${id}-input`;
  const listId = `${id}-list`;
  const optionId = (index: number) => `${id}-option-${index}`;

  const [query, setQuery] = useState("");
  const [search, setSearch] = useState<SearchState>({
    status: "idle",
    results: [],
  });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  // Bumped by "Try again", to run the same search again.
  const [attempt, setAttempt] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const trimmed = query.trim();
  const searchable = trimmed.length >= SEARCH_MIN_LENGTH;

  // Search 300 ms after typing stops. A newer query aborts the older request
  // and its answer is ignored, so a slow old answer never replaces a newer one.
  useEffect(() => {
    if (!searchable) return;
    const controller = new AbortController();
    const stale = () => controller.signal.aborted;

    const timer = setTimeout(async () => {
      setSearch((current) => ({ ...current, status: "loading" }));
      try {
        const url = new URL("/api/search", window.location.origin);
        url.searchParams.set("q", trimmed);
        const response = await fetch(url, { signal: controller.signal });
        // An error page from the proxy (app down) is not JSON.
        const body: unknown = await response.json().catch(() => null);
        if (stale()) return;

        if (!response.ok) {
          const error = errorSchema.safeParse(body);
          setSearch({
            status: "error",
            results: [],
            error: error.success ? error.data.error : FAILED,
          });
          return;
        }
        const data = resultsSchema.safeParse(body);
        setSearch(
          data.success
            ? { status: "done", results: data.data.results }
            : { status: "error", results: [], error: FAILED },
        );
        setActive(-1);
      } catch {
        // No answer at all: offline, or the server can't be reached.
        if (!stale())
          setSearch({
            status: "error",
            results: [],
            error: networkMessage(FAILED),
          });
      }
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, searchable, attempt]);

  const results = searchable ? search.results : [];
  const expanded = open && results.length > 0;
  const status = statusText(searchable, search);

  function canAdd(movie: Movie) {
    return !listFull && !isOnList(movie.id);
  }

  function add(movie: Movie) {
    if (canAdd(movie)) onAdd(movie);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (results.length === 0) return;
    const last = results.length - 1;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setOpen(true);
        setActive((index) => (index >= last ? 0 : index + 1));
        break;
      case "ArrowUp":
        event.preventDefault();
        setOpen(true);
        setActive((index) => (index <= 0 ? last : index - 1));
        break;
      case "Enter": {
        const movie = results[active];
        if (expanded && movie) {
          event.preventDefault();
          add(movie);
        }
        break;
      }
      case "Escape":
        if (expanded) {
          event.preventDefault();
          setOpen(false);
          setActive(-1);
        }
        break;
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <label htmlFor={inputId} className="text-label text-muted">
        Search
      </label>
      <input
        ref={inputRef}
        id={inputId}
        type="text"
        role="combobox"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          expanded && active >= 0 ? optionId(active) : undefined
        }
        autoComplete="off"
        spellCheck={false}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          setActive(-1);
        }}
        onKeyDown={onKeyDown}
        className="h-13 w-full border border-line-strong bg-surface px-4 text-body text-text placeholder:text-faint"
      />

      {/* Also announces the number of results, which only screen readers see. */}
      <p
        role="status"
        className={status.visible ? "text-label text-muted" : "sr-only"}
      >
        {status.text}
      </p>
      {searchable && search.status === "error" && (
        <button
          type="button"
          onClick={() => {
            setAttempt((count) => count + 1);
            // The button disappears while searching; keep focus in the box.
            inputRef.current?.focus();
          }}
          className="flex min-h-11 items-center self-start text-label font-medium text-text underline underline-offset-4"
        >
          Try again
        </button>
      )}

      <ul
        id={listId}
        role="listbox"
        aria-label="Search results"
        hidden={!expanded}
        className="border border-line bg-surface py-2"
      >
        {results.map((movie, index) => {
          const onList = isOnList(movie.id);
          const addable = canAdd(movie);
          const state = onList
            ? "On the list"
            : listFull
              ? "List is full"
              : null;
          return (
            <li
              key={movie.id}
              id={optionId(index)}
              role="option"
              aria-label={[
                movie.title,
                movie.year,
                state?.toLowerCase() ?? "add",
              ]
                .filter((part) => part !== null)
                .join(", ")}
              aria-selected={index === active}
              aria-disabled={!addable}
              // Keep focus in the input, so the list doesn't close on click.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => add(movie)}
              // The highlight is an inset border, not a background, so the
              // muted text keeps its contrast on the surface colour.
              className={`flex min-h-11 items-center justify-between gap-4 px-4 py-3 outline-1 -outline-offset-1 ${
                index === active
                  ? "outline-text"
                  : addable
                    ? "outline-transparent hover:outline-line-strong"
                    : "outline-transparent"
              } ${addable ? "cursor-pointer" : "cursor-default"}`}
            >
              <span className="min-w-0 break-words">
                <span className="text-text">{movie.title}</span>
                {movie.year !== null && (
                  <span className="text-muted"> {movie.year}</span>
                )}
              </span>
              {state ? (
                <span className="shrink-0 text-label text-muted">{state}</span>
              ) : (
                <span className="flex shrink-0 items-center gap-2 font-medium">
                  <svg
                    aria-hidden="true"
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  >
                    <path d="M8 2v12M2 8h12" />
                  </svg>
                  Add
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function statusText(
  searchable: boolean,
  search: SearchState,
): { text: string; visible: boolean } {
  if (!searchable) return { text: "", visible: false };
  switch (search.status) {
    case "loading":
      return { text: "Searching…", visible: true };
    case "error":
      return { text: search.error ?? FAILED, visible: true };
    case "done": {
      const count = search.results.length;
      if (count === 0) return { text: "No movies found.", visible: true };
      return {
        text: count === 1 ? "1 movie found." : `${count} movies found.`,
        visible: false,
      };
    }
    default:
      return { text: "", visible: false };
  }
}
