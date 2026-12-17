"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { networkMessage } from "@/lib/network-error";
import { savePick } from "@/lib/pick-result";
import { apiErrorSchema } from "@/lib/schemas/api";
import type { Movie } from "@/lib/schemas/movie";
import { PICK_MIN_MOVIES, pickResponseSchema } from "@/lib/schemas/pick";

const FAILED = "Something went wrong. Please try again.";

/** "Pick for us": asks /api/pick, saves the answer and opens /result. */
export function PickButton({ list }: { list: Movie[] }) {
  const router = useRouter();
  const helperId = useId();
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tooFew = list.length < PICK_MIN_MOVIES;

  // Next.js keeps this page mounted but hidden after moving to /result
  // (cacheComponents uses React <Activity>), and hiding runs effect cleanups.
  // Reset here, or the button would still say "Picking…" on the way back.
  useEffect(
    () => () => {
      setPicking(false);
      setError(null);
    },
    [],
  );

  async function pick() {
    setPicking(true);
    setError(null);
    let message = FAILED;
    try {
      const response = await fetch("/api/pick", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ movies: list }),
      });
      const json: unknown = await response.json().catch(() => null);
      if (response.ok) {
        const answer = pickResponseSchema.safeParse(json);
        if (answer.success) {
          savePick(answer.data.movie, answer.data.reason, list);
          router.push("/result");
          // picking stays true, so the button stays disabled until /result
          // opens. (If that navigation failed, it would stay disabled until a
          // reload; Next.js reports navigation errors as a page error anyway.)
          return;
        }
      } else {
        const apiError = apiErrorSchema.safeParse(json);
        if (apiError.success) message = apiError.data.error;
      }
    } catch {
      // Offline, the server can't be reached, or the answer couldn't be saved.
      message = networkMessage(FAILED);
    }
    setError(message);
    setPicking(false);
  }

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        onClick={pick}
        disabled={tooFew || picking}
        aria-busy={picking}
        aria-describedby={tooFew ? helperId : undefined}
        className="h-13 w-full bg-text text-body font-semibold text-bg disabled:bg-line-strong disabled:text-muted"
      >
        {picking ? "Picking…" : "Pick for us"}
      </button>
      {tooFew && (
        <p id={helperId} className="text-label text-muted">
          Add at least two movies.
        </p>
      )}
      <p role="status" className="sr-only">
        {picking ? "Picking a movie…" : ""}
      </p>
      {error && (
        <p role="alert" className="text-label text-text">
          {error}
        </p>
      )}
    </div>
  );
}
