import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SiteFooter } from "./site-footer";

describe("SiteFooter", () => {
  it("credits TMDB as the source of the movie data", () => {
    render(<SiteFooter />);

    expect(screen.getByRole("contentinfo")).toHaveTextContent(
      "Movie data from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.",
    );
  });
});
