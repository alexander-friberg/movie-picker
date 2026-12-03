import Link from "next/link";
import { SiteHeader } from "@/components/site-header";

// Placeholder content: T17 fills this page with the AI's pick from /api/pick.
export default function ResultPage() {
  return (
    <>
      <SiteHeader backHref="/" />
      <main className="grid gap-12 wide:grid-cols-[240px_1fr]">
        <div className="flex aspect-[2/3] w-full max-w-60 items-center justify-center border border-line bg-surface text-label text-muted">
          Poster
        </div>

        <div className="flex flex-col gap-8">
          <section className="flex flex-col gap-2">
            <p className="text-label text-muted">The AI picked</p>
            <h1 className="text-title">Movie title</h1>
            <p className="text-body text-muted">Year · Genres</p>
          </section>

          <section className="flex max-w-3xl flex-col gap-2">
            <h2 className="text-label text-muted">Why</h2>
            <p className="text-body">The AI&apos;s reason will appear here.</p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-label text-muted">Also on the list</h2>
          </section>

          <div className="flex flex-wrap gap-4">
            <Link
              href="/"
              className="flex h-13 items-center bg-text px-8 text-body font-semibold text-bg"
            >
              Change the list
            </Link>
            {/* T17 makes this clear the list first. */}
            <Link
              href="/"
              className="flex h-13 items-center border border-line-strong px-8 text-body font-medium"
            >
              New list
            </Link>
          </div>
        </div>
      </main>
    </>
  );
}
