"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

type CrashScreenProps = {
  error: unknown;
  /** Next.js re-fetches and re-renders the failed part of the page. */
  retry: () => void;
};

/** Shown by app/error.tsx and app/global-error.tsx instead of a blank page. */
export function CrashScreen({ error, retry }: CrashScreenProps) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    // The browser console is the only place a client-side crash is recorded.
    console.error(error);
  }, [error]);

  // Focus the message, so screen readers announce it and focus isn't lost
  // with the element that was removed.
  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <main className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <h1 ref={heading} tabIndex={-1} className="text-headline">
          Something went wrong.
        </h1>
        <p className="max-w-lead text-lead text-muted">
          This page stopped working. You can try again or go back to the list.
        </p>
      </section>
      <div className="flex flex-col gap-4 wide:flex-row">
        <button
          type="button"
          onClick={retry}
          className="flex h-13 items-center justify-center bg-text px-8 text-body font-semibold text-bg"
        >
          Try again
        </button>
        <Link
          href="/"
          className="flex h-13 items-center justify-center border border-line-strong px-8 text-body font-medium"
        >
          Back to the list
        </Link>
      </div>
    </main>
  );
}
