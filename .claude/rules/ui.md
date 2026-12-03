---
paths:
  - "app/**/*.tsx"
  - "components/**/*.tsx"
  - "app/**/*.css"
---

# UI rules

The approved design is the two screenshots in `docs/images/pick-screen.png` and `docs/images/answer-screen.png`. Match them; don't redesign.

## Look

Minimalist and dark. One font, thin borders, **square corners everywhere** (`rounded-none`, no `rounded-*`), one filled button per screen. No gradients, shadows, emoji or decorative icons. The only icons are line icons for add (+), remove (×) and back (←), drawn as inline SVG with `aria-hidden="true"`.

## Tokens

Define these once as Tailwind theme tokens in `app/globals.css` and use the token names, never raw hex values in components.

| Token | Value | Used for |
| --- | --- | --- |
| `bg` | `#1C1B19` | page background |
| `surface` | `#22211E` | input, suggestion list, list rows |
| `line` | `#34322E` | 1 px borders on surfaces |
| `line-strong` | `#4A4842` | input border, secondary button, disabled button |
| `text` | `#FBEFC4` | main text, primary button background |
| `muted` | `#9A968A` | labels, years, helper text |
| `faint` | `#8F8B80` | footer, placeholder, row numbers |

Font: Inter (via `next/font/google`), weights 400, 500 and 600.

| Element | Size / weight |
| --- | --- |
| App name | 18 px / 600 |
| Page headline (h1) | 36 px / 600, letter-spacing −0.02em |
| Answer title (h1) | 44 px / 600 |
| Lead text under h1 | 17 px / 400, `muted`, max ~620 px wide |
| Body, list rows | 15–16 px / 400 |
| Labels, helper text | 14 px / 400, `muted` |
| Footer | 13 px, `faint` |

Layout: content max-width 1040 px, centred; page padding 40 px top, 32 px sides; 56 px between sections; 48 px between the two columns; columns stack below ~880 px. Inputs and primary buttons are 52 px tall.

## Copy

- Pick screen headline: "Can't agree on what movie to watch?"
- Lead: "Add movies you want to watch to the list and let an AI decide which one fits you best."
- Labels: "Search", "Tonight's list", counter "N of 10", button "Pick for us", helper "Add at least two movies."
- Answer screen: "The AI picked", "Why", "Also on the list", buttons "Change the list" and "New list", link "Back to the list".
- Footer on both screens: "Movie data from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB."

## Accessibility (required, not polish)

- Real `<button>`, `<a href>`, `<input>` with a `<label>`. Never `onClick` on a `div` or `span`.
- Icon-only buttons have an `aria-label` that names the movie ("Remove Knives Out from the list").
- Touch targets at least 44 × 44 px. Visible focus outline (2 px, `text` colour, 2 px offset).
- Text contrast at least 4.5:1; the tokens above already pass on `bg` and `surface`.
- The autocomplete is keyboard-usable: arrow keys move through suggestions, Enter adds, Escape closes.
