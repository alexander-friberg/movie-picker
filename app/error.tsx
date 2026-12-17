"use client";

import { CrashScreen } from "@/components/crash-screen";
import { SiteHeader } from "@/components/site-header";

// Replaces a page that crashed while rendering. The root layout (and its
// footer) stays.
export default function Error({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <>
      <SiteHeader />
      <CrashScreen error={error} retry={retry} />
    </>
  );
}
