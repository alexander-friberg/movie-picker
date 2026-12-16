import type { Metadata } from "next";
import { PickResult } from "@/components/pick-result";
import { SiteHeader } from "@/components/site-header";

// Its own title, so Next.js announces the new page to screen readers (its route
// announcer speaks when document.title changes).
export const metadata: Metadata = { title: "The AI's pick · Movie Picker" };

// The pick lives in the browser's sessionStorage, so the content is rendered
// on the client by PickResult.
export default function ResultPage() {
  return (
    <>
      <SiteHeader backHref="/" />
      <PickResult />
    </>
  );
}
