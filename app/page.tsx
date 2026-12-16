import { SiteHeader } from "@/components/site-header";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="flex flex-col gap-14">
        <section className="flex flex-col gap-3">
          <h1 className="text-headline">
            Can&apos;t agree on what movie to watch?
          </h1>
          <p className="max-w-lead text-lead text-muted">
            Add movies you want to watch to the list and let an AI decide which
            one fits you best.
          </p>
        </section>

        <div className="grid gap-12 wide:grid-cols-2">
          {/* Placeholder: T14 adds the search box with autocomplete. */}
          <section className="flex flex-col gap-3">
            <h2 className="text-label text-muted">Search</h2>
            <div className="h-13 border border-line-strong bg-surface" />
          </section>

          {/* Placeholder: T15 adds tonight's list and T17 the "Pick for us" button. */}
          <section className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between">
              <h2 className="text-label text-muted">Tonight&apos;s list</h2>
              <span className="text-label text-muted">0 of 10</span>
            </div>
            <div className="h-13 border border-line bg-surface" />
          </section>
        </div>
      </main>
    </>
  );
}
