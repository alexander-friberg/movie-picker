"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { clearPick, useSavedPick } from "@/lib/pick-result";
import { clearList } from "@/lib/tonight-list";

const POSTER_BASE = "https://image.tmdb.org/t/p/w500";

/** The answer screen: the AI's pick, why, and the rest of the list. */
export function PickResult() {
  const router = useRouter();
  const result = useSavedPick();
  const leaving = useRef(false);
  // The poster URL that failed to load (TMDB's image server down or slow).
  // Cleared when the page is hidden, so the next visit tries again.
  const [brokenPoster, setBrokenPoster] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const hasResult = Boolean(result);

  // Nothing picked (e.g. /result opened directly, or shown again with Back
  // after "New list"): go to the pick screen.
  useEffect(() => {
    if (result === null && !leaving.current) router.replace("/");
  }, [result, router]);

  // Next.js keeps this page mounted but hidden after leaving it (cacheComponents
  // uses React <Activity>), and hiding runs effect cleanups. Reset here so the
  // redirect above works when the page is shown again.
  useEffect(
    () => () => {
      leaving.current = false;
      setBrokenPoster(null);
    },
    [],
  );

  // Move focus to the answer when it appears (also when the page is shown
  // again), so screen readers start reading here and focus isn't lost with the
  // pick button, which is now hidden.
  useEffect(() => {
    if (hasResult) heading.current?.focus();
  }, [hasResult]);

  // undefined: the first render, before sessionStorage is read.
  if (!result) return <main />;

  const { movie, reason, list } = result;
  const posterUrl = movie.posterPath
    ? `${POSTER_BASE}${movie.posterPath}`
    : null;
  const others = list.filter((m) => m.id !== movie.id);
  const details = [movie.year, movie.genres.join(", ")]
    .filter((part) => part !== null && part !== "")
    .join(" · ");

  function newList() {
    leaving.current = true;
    clearList();
    clearPick();
    router.push("/");
  }

  return (
    <main className="grid gap-12 wide:grid-cols-[240px_1fr]">
      {posterUrl && posterUrl !== brokenPoster ? (
        <Image
          src={posterUrl}
          alt={`Poster for ${movie.title}`}
          width={240}
          height={360}
          unoptimized
          preload
          onError={() => setBrokenPoster(posterUrl)}
          className="aspect-[2/3] w-full max-w-60 border border-line bg-surface object-cover"
        />
      ) : (
        <div className="flex aspect-[2/3] w-full max-w-60 items-center justify-center border border-line bg-surface text-label text-muted">
          No poster
        </div>
      )}

      <div className="flex flex-col gap-8">
        <section className="flex flex-col gap-2">
          <p className="text-label text-muted">The AI picked</p>
          <h1 ref={heading} tabIndex={-1} className="text-title break-words">
            {movie.title}
          </h1>
          {details && <p className="text-body text-muted">{details}</p>}
        </section>

        <section className="flex max-w-3xl flex-col gap-2">
          <h2 className="text-label text-muted">Why</h2>
          <p className="text-body">{reason}</p>
        </section>

        {others.length > 0 && (
          <section className="flex flex-col gap-2">
            <h2 className="text-label text-muted">Also on the list</h2>
            <ul role="list" className="flex flex-col">
              {others.map((other) => (
                <li key={other.id} className="text-body">
                  {other.title}
                  {other.year !== null && (
                    <span className="text-muted"> {other.year}</span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Stacked and full width on narrow screens, where they don't fit side by side. */}
        <div className="flex flex-col gap-4 wide:flex-row">
          <Link
            href="/"
            className="flex h-13 items-center justify-center bg-text px-8 text-body font-semibold text-bg"
          >
            Change the list
          </Link>
          <button
            type="button"
            onClick={newList}
            className="flex h-13 items-center justify-center border border-line-strong px-8 text-body font-medium"
          >
            New list
          </button>
        </div>
      </div>
    </main>
  );
}
