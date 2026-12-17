"use client";

import { CrashScreen } from "@/components/crash-screen";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { inter } from "./fonts";
import "./globals.css";

// Replaces the root layout when the layout itself crashes, so it has its own
// <html> and <body>, styles and font.
export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <html lang="en" className={inter.variable}>
      <body>
        <title>Something went wrong · Movie Picker</title>
        <div className="mx-auto flex min-h-dvh max-w-content flex-col gap-14 px-8 pt-10 pb-10">
          <SiteHeader />
          <CrashScreen error={error} retry={retry} />
          <SiteFooter />
        </div>
      </body>
    </html>
  );
}
