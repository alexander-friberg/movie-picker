import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { SiteFooter } from "@/components/site-footer";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Movie Picker",
  description:
    "Add the movies your group wants to watch and let an AI pick the one that fits best.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={inter.variable}>
      <body>
        <div className="mx-auto flex min-h-dvh max-w-content flex-col gap-14 px-8 pt-10 pb-10">
          {children}
          <SiteFooter />
        </div>
      </body>
    </html>
  );
}
