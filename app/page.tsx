import { MoviePicker } from "@/components/movie-picker";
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

        <MoviePicker />
      </main>
    </>
  );
}
