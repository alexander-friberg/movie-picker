import { Inter } from "next/font/google";

// Shared by the root layout and global-error, which replaces the layout.
export const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});
