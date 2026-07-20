# Optional scrolling hero

The template defaults to a static, single-screen paper introduction. This recipe
is a first-class opt-in for papers that benefit from a scroll-led explanation,
without carrying Blind Refusal's paper-specific sprites, copy, phases, or timing
into every future microsite.

## Add it to a paper

1. Copy `scrolling-hero.css` and `scrolling-hero.js` into that paper's local
   assets (or keep these paths if the example directory is deployed).
2. Load the stylesheet after `styles.css`, and load the script with `defer`.
3. Paste the contents of `snippet.html` inside the existing
   `<div class="paper-demo-slot" data-paper-demo-slot></div>`.
4. Replace the three example steps with paper-specific markup. Add or remove
   `[data-hero-step]` elements freely; the script derives its phases from the
   number present.
5. Add `{ id: "demo", href: "#demo", label: "Demo" }` to
   `MintSiteNavConfig.local.sections` only when the demo is actually enabled.

The recipe is deliberately visual-content agnostic. A paper owns everything
inside the slot, while the shared MINT contract continues to own `.top-banner`
and `#siteNav`.

## Contract boundaries

- Do not modify, wrap, or measure the shared banner. The sticky stage uses the
  banner's published `--banner-h` value.
- Do not copy the MINT sitemap into the demo or its navigation.
- Keep the static title and subtitle outside the demo so the paper remains
  understandable if JavaScript is unavailable.
- Preserve the reduced-motion rules. They turn the steps into an ordinary
  document flow instead of hiding content or forcing a long scroll.
- Treat this as a starting point: bespoke visuals and interactions still need
  per-paper accessibility, responsive, and performance review.
