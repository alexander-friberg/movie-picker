import Link from "next/link";

type SiteHeaderProps = {
  /** Shows "Back to the list" on the right, linking here. */
  backHref?: string;
};

export function SiteHeader({ backHref }: SiteHeaderProps) {
  return (
    <header className="flex items-center justify-between">
      <Link href="/" className="flex min-h-11 items-center text-app-name">
        Movie Picker
      </Link>
      {backHref && (
        <Link
          href={backHref}
          className="flex min-h-11 items-center gap-2 text-body text-muted hover:text-text"
        >
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path d="M13 8H3M7 4 3 8l4 4" />
          </svg>
          Back to the list
        </Link>
      )}
    </header>
  );
}
