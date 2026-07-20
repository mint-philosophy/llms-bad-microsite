# Instantiating a new microsite from `microsite-template`

This template is the shared shell for MINT Lab single-paper microsites. Paper
content comes from a hand-edited `paper.config.json` plus a generated
`paper-content.js`. The site-wide banner and fixed sidebar are inherited from
`mintresearch.org`; the paper owns its local theme and section outline.
Instantiating a new site means (1) copying the template, (2) filling the
placeholders and config, (3) generating `paper-content.js`, (4) describing the
paper's local navigation once, and (5) verifying + committing.

---

## 0. What's generic vs per-paper

**Generic (normally do not edit when instantiating):** `styles.css`, `theme.css`,
`theme.js`, `script.js`, the favicons, `minty-blog-image.webp`,
`scripts/extract_paper.py`, `scripts/sync_from_source.py`,
`scripts/check_site_contracts.mjs`, `examples/scrolling-hero/`, both workflows in
`.github/workflows/`, `.gitignore`, and `.gitattributes`.
The extractor has no paper-specific content baked into its defaults. Any unusual
cleanup is an explicit, reviewable `specialCases` entry in the paper config.

The banner and global primary navigation are also generic, but are not copied assets: the
template loads their shared contracts from `https://mintresearch.org/assets/`
(including the versioned navigation contract). This keeps the MINT shell
consistent while `theme.css`, `styles.css`, and the paper's local outline remain
under the paper site's control.

**Per-paper (you create/fill these):** `index.html` (placeholders plus local nav
config), `paper.config.json` (from `paper.config.json.template`), `README.md` (from
`README.template.md`), `paper-assets/` (the raw source — git-ignored), and the
generated `paper-content.js` + `assets/paper-figures/`.

---

## 1. Copy the template

```bash
cp -r microsite-template ../<paper-slug>-microsite
cd ../<paper-slug>-microsite
rm -rf .git                      # start a fresh history (step 8)
mv paper.config.json.template paper.config.json
mv README.template.md README.md
# keep paper.config.example.json around as a filled reference, or delete it
```

---

## 2. Fill the `index.html` placeholders

`index.html` uses `{{UPPERCASE_DOUBLE_BRACE}}` placeholders. Replace every one:

| Placeholder | What goes there | Example |
|:---|:---|:---|
| `{{PAPER_TITLE}}` | Full paper title for the Paper section and bibliographic metadata. | `Blind Refusal: Language Models Refuse to Help Users Evade Unjust, Absurd, and Illegitimate Rules` |
| `{{PAPER_TITLE_SHORT}}` | Short display name — hero `<h1>`, `<title>`, and the injected sidebar page label. | `Blind Refusal` |
| `{{PAPER_SLUG}}` | URL/path slug used by the search placeholder and local navigation id. | `blind-refusal` |
| `{{META_DESCRIPTION}}` | `<meta name="description">` text. | `A MINT Lab microsite for Blind Refusal: …` |
| `{{VENUE_LINE}}` | Hero kicker (venue/status line). | `Forthcoming / Conference on Language Modelling 2026` |
| `{{PAPER_SUBTITLE}}` | Plain-text hero subtitle. Per-paper span styling is a creative decision — start plain, embellish later if you want. | `Language Models Refuse to Help Users Evade Unjust, Absurd, and Illegitimate Rules` |
| `{{AUTHORS_LINE}}` | Byline markup: one `<span>Name<sup>N</sup></span>` per author. | `<span>Cameron Pattison<sup>1</sup></span> …` |
| `{{AFFILIATIONS}}` | Affiliation footnotes: one `<p><sup>N</sup> Institution</p>` per affiliation. Leave the div empty if there are none. | `<p><sup>1</sup> Vanderbilt University</p> …` |
| `{{EXTERNAL_LINKS}}` | The link row `<a>`s (arXiv / PDF / GitHub / blog / dashboard). Copy the pattern from `paper.config.example.json`'s reference site or the git history; keep only the links this paper has. | see the reference site |
| `{{BIBTEX}}` | Raw BibTeX entry (goes inside `<pre><code>…`). Escape `<`/`>`/`&` if present. | `@misc{key, title={…}, …}` |
| `{{SITE_DOMAIN}}` | This paper's deployed subdomain, shown in the footer statusline. | `blindrefusal.mintresearch.org` |
| `{{FIGURE_LINKS}}` | Right-rail quick-jump anchors to figures. Empty if no figures. | `<a href="#figure-1">Figure 1</a> / <a href="#figure-2">Figure 2</a>` |

The default hero is intentionally static. It includes an inert extension point:

```html
<div class="paper-demo-slot" data-paper-demo-slot></div>
```

Leave it empty unless this paper is getting an interactive demo. The default
page contains no demo scroll distance, sticky phases, or animation machinery.
For a reusable starting point, see `examples/scrolling-hero/README.md`; its
optional module supplies generic sticky steps and reduced-motion behaviour
without importing Blind Refusal's bespoke sprites, copy, or timing.

---

## 3. Put the source in `paper-assets/`

`paper-assets/` is **git-ignored**. Place the raw source there matching the paths
you'll declare in `paper.config.json` → `inputs`:

- `inputs.pdf` — e.g. `paper-assets/<arxiv-id>v1.pdf`
- `inputs.latexDir` — e.g. `paper-assets/latex from arxiv/` (containing `main.tex`,
  `main.bbl`, figure assets, etc.)

For an arXiv paper you can let the sync script fetch these (`python3
scripts/sync_from_source.py`), or download them by hand from
`https://arxiv.org/e-print/<bare-id>` and `https://arxiv.org/pdf/<bare-id>`.

---

## 4. Write `paper.config.json`

Fill `paper.config.json` (from the `.template`). Reference the fully-worked
`paper.config.example.json` (the reference site's real config) for the exact shape
of `figures`, `tables`, `citationAliases`, and `specialCases`.

Key fields:

- `title`, `authors[]` — bibliographic.
- `source` — `kind` (`"arxiv"` | `"url"` | `"private"`), `label`, `url` (REQUIRED
  for arxiv/url, FORBIDDEN for private), `id`, `note`.
- `autoSyncFromSource` — defaults to `false`. Leave the safe default in place while
  reviewing a new site. Set it to `true` only as a deliberate opt-in when the
  declared arXiv source is authoritative. It must remain `false` for
  `source.kind: "private"`.
- `inputs` — `pdf`, `latexDir`, `bbl` paths (relative to the repo root).
- `figures[]` / `tables[]` — declarative figure/table definitions (schema below).
- `citationAliases` — `{ bibKey: ["in-text form", …] }` extra in-text citation
  strings to linkify beyond what the extractor auto-detects.
- `specialCases` — explicit extractor escape hatches. With `{}`, extraction is
  generic. Supported corrections include:
  - `skipExactLines: string[]` — discard only exact normalized lines.
  - `skipLinePrefixes: string[]` — discard normalized lines beginning with one of
    these prefixes.
  - `paragraphSplitLabels: string[]` — begin a new paragraph when one of these
    labels occurs in an extracted line.
  - `sectionOverrides: object[]` — replace the `title` and/or `paragraphs` of a
    section selected by `id`. A missing section is an error unless the override
    explicitly sets `appendIfMissing: true` and supplies both fields.
  - `figure1FromLatexAsset: string` — explicitly copy a named asset from
    `inputs.latexDir` as Figure 1.

For example:

```json
"specialCases": {
  "skipExactLines": ["Preprint. Under review."],
  "skipLinePrefixes": ["Running title:"],
  "paragraphSplitLabels": ["Limitations."],
  "sectionOverrides": [
    {
      "id": "6-conclusion",
      "title": "6 Conclusion"
    }
  ]
}
```

These settings are paper-owned data, not reasons to add a paper-specific branch
to `extract_paper.py`.

Validation: `extract_paper.py` refuses to run if `source` is inconsistent (missing
`url` for arxiv/url, or `url` present for private).

---

## 5. Generate `paper-content.js`

```bash
pip install pypdf pillow
python3 scripts/extract_paper.py          # reads paper.config.json + paper-assets/
```

This writes `paper-content.js` (all the `window.PAPER_*` globals + `PAPER_META`
with a fresh `sourceHash`/`retrievedAt`) and copies explicitly configured figures
into `assets/paper-figures/`. Inspect the output and express any exceptional
cleanup in `specialCases` (§4).

The extractor does **not** guess that the first embedded image on a particular PDF
page is Figure 1. Declare figures in the config and, when necessary, name the
exact LaTeX asset with `figure1FromLatexAsset`.

### The `paper-content.js` data contract

`paper-content.js` is the single source of truth for rendered content. If you ever
need to build it **without** the extractor (e.g. no PDF exists and you're parsing
LaTeX directly, or hand-authoring), it must define these globals, each an array of
plain objects, in this exact shape. `script.js` reads them directly.

**`window.PAPER_SECTIONS`** — ordered list of paper sections; drives the body and
the nav.
```js
{ "id": "3-1-taxonomy-design",   // DOM id + nav anchor (#<id>); slug, unique
  "title": "3.1 Taxonomy design", // heading text. A leading "3.1"/"A"/"A.2" prefix
                                   //   drives the section-num badge AND appendix
                                   //   detection (a single leading capital letter =
                                   //   appendix section, auto-inserts the Appendix
                                   //   divider before the first one).
  "paragraphs": [                  // array of strings, rendered in order as <p>.
    "Body text …",                 //   Special-cased by prefix:
    "Figure 1: caption text …",    //   • "Figure N:" → replaced by the matching
    "Table 1: caption text …",     //     PAPER_FIGURES entry (caption = this string)
    "- A bullet-like line"         //   • "Table N:"  → replaced by matching PAPER_TABLES
  ]                                //   • /^-[A-Za-z]/ → gets the "list-like" class
}                                  //   The section with id "references" ignores
                                   //   paragraphs and renders PAPER_REFERENCES instead.
                                   //   id "abstract" → num "00"; "references" → "refs".
```

**`window.PAPER_FOOTNOTES`** — paper footnotes; `[]` if none (the div hides itself).
```js
{ "marker": "1",            // superscript marker
  "text": "Footnote text (URLs auto-linked)." }
```

**`window.PAPER_TABLES`** — declarative tables; each is slotted into its section
where a paragraph starts with `captionPrefix`.
```js
{ "label": "Table 1",
  "sectionId": "3-1-taxonomy-design",  // MUST match a PAPER_SECTIONS id
  "captionPrefix": "Table 1:",         // paragraph in that section starting with
                                       //   this string is replaced by the table
  "caption": "Full caption shown as <figcaption>.",
  "headers": ["Group", "Authority", "…"],   // column headers (rendered as <th>)
  "rows": [ ["Government", "National", "24", "…"], … ]  // string[][]; first cell of
                                                        //   each row is a row <th>
}
```

**`window.PAPER_FIGURES`** — declarative figures; slotted like tables.
```js
{ "label": "Figure 1",
  "sectionId": "1-introduction",       // MUST match a PAPER_SECTIONS id
  "captionPrefix": "Figure 1:",        // matching paragraph becomes the figure;
                                       //   that paragraph's full text = figcaption
  "src": "assets/paper-figures/figure-1.png",
  "alt": "Alt text." }
```
(The figure's DOM id is derived from `label`: `Figure 1` → `#figure-1`, which is
what right-rail `{{FIGURE_LINKS}}` anchors point at.)

**`window.PAPER_REFERENCES`** — bibliography; rendered as an ordered list in the
`references` section.
```js
{ "key": "bai_training_2022",          // bib key (informational)
  "id": "ref-bai-training-2022",       // DOM id; citation links point at #<id>
  "label": "Bai et al., 2022",         // short in-text form (informational)
  "text": "Yuntao Bai, … arXiv:2204.05862 [cs]." }  // full reference; URLs auto-linked
```

**`window.PAPER_CITATION_ALIASES`** — in-text citation strings to hyperlink to
references. `script.js` wraps each exact occurrence in body paragraphs.
```js
{ "text": "Wellman and Simmons (2005)", // exact in-text string to linkify
  "refId": "ref-wellman-just-2005",      // target — MUST match a PAPER_REFERENCES id
  "key": "wellman_just_2005" }           // bib key (informational)
```

**`window.PAPER_META`** — generated provenance (never hand-edit when using the
extractor).
```js
{ "source": { "kind": "arxiv", "label": "arXiv", "url": "https://arxiv.org/abs/…" },
                                         // url omitted entirely when kind == "private"
  "retrievedAt": "2026-07-13T02:09:52Z", // UTC ISO stamp of extraction time
  "sourceHash": "9656aea8117c" }         // 12-hex truncated SHA-256 of source inputs
```

---

## 6. Configure the shared sidebar and local outline

Do not copy the whole MINT navigation tree into this repository. The fixed sidebar loads
the versioned global navigation contract from `mintresearch.org`. This paper adds
one local page beneath the canonical `microsites` group and supplies its section
outline through `window.MintSiteNavConfig` in `index.html`:

```js
window.MintSiteNavConfig = {
  target: "#siteNav",
  local: {
    parentId: "microsites",
    currentId: "{{PAPER_SLUG}}",
    label: "{{PAPER_TITLE_SHORT}}",
    href: "#top",
    sections: [
      { id: "paper", href: "#paper", label: "Paper" },
      { id: "abstract", href: "#abstract", label: "Abstract" },
      { id: "introduction", href: "#1-introduction", label: "Introduction" },
      { id: "references", href: "#references", label: "References" },
      {
        id: "appendix",
        href: "#appendix",
        label: "Appendix",
        children: [
          { id: "appendix-a", href: "#a-first-appendix", label: "A First appendix" }
        ]
      },
      { id: "about", href: "#about-site", label: "About" }
    ]
  }
};
```

Replace the example `sections` with entries matching the real
`PAPER_SECTIONS` ids. The shared renderer uses this one list for the paper branch
in the fixed navigation and the degraded local fallback. The global labels,
URLs, ordering, and glyphs stay
owned by `mintresearch.org`; this repository owns only its injected paper node and
local outline. The shared renderer produces this order:

`Microsites → current paper → local outline → canonical sibling microsites`

Do not add an “On this page” divider or copy the canonical microsite entries into
the fallback. The HTML fallback stays deliberately small; `script.js` fills its
paper outline from `local.sections`, and the shared renderer replaces it when the
mintresearch.org asset loads.

Rules:

- For a new paper, keep `local.parentId: "microsites"`; set `local.currentId`
  to the paper slug, `label` to the short title, and `href` to `"#top"`.
- Each section `href` is `#<section.id>` — copy ids from `paper-content.js`.
- Group appendices with `children`; keep **About** last.
- The default has no **Demo** entry. Add one only after enabling a bespoke demo
  or the opt-in `examples/scrolling-hero/` recipe.
- Not every deep subsection needs a nav line. Choose a useful reading outline,
  but do not hand-edit the inherited global navigation.

---

## 7. Verify

Run the offline source-contract and extractor checks, then serve and inspect the
actual page:

```bash
node scripts/check_site_contracts.mjs
node --check script.js
node --check theme.js
python3 -m unittest discover -s tests
python3 -m http.server 8000    # visit http://localhost:8000
```

`check_site_contracts.mjs` works both here in the uninstantiated template and in
a paper repo after `paper.config.json` and `paper-content.js` exist. In an
instantiated paper it also rejects unreplaced placeholders and broken configured
section anchors. It is a source-contract check, not a substitute for the browser
review below.

Confirm: zero console errors; exactly one inherited banner renders without
clipping; the shared navigation includes **Papers**, Agent Reports, the injected
paper, its local sections, and the canonical sibling microsites in that order;
there is no **Publications** or “On this page” label; the collapse control and
scroll-spy work; the static hero shows the title/subtitle without an empty demo
scroll region; the statusline updates on scroll; the **About → Source** block
renders from `PAPER_META`; and figures, tables, and citation links resolve.

Check at a normal desktop width, the narrow 901px desktop case with the 240px
sidebar, 390px portrait, and mobile landscape. The sidebar must scroll through
the complete sitemap, the mobile drawer must not move the banner off-screen, and
the page must have no horizontal overflow.

Also check typography: sustained paper prose and references should use Newsreader,
as should the paper title, authors, and affiliations. The hero display,
navigation, controls, compact metadata, code, and data tables should use
JetBrains Mono. Those roles are expressed by `--font-prose`, `--font-ui`, and
`--font-display`; preserve the semantic tokens in paper-specific CSS.

Because the shared scripts, stylesheet, logo, and Minties are loaded from
`https://mintresearch.org`, a strict Content Security Policy must allow that
origin for scripts, styles, and images. This runtime dependency is intentional:
it is what keeps Mint's banner and global navigation as the source of truth.

---

## 8. Git init + first commit

```bash
git init -b main
git add -A
git commit -m "<paper-slug>-microsite v1 from microsite-template"
```

Git uses your existing user name and email. If it asks you to configure them, use
the identity you want attached to this repository (for example,
`git config user.name "Your Name"` and `git config user.email "you@example.com"`).

`paper-assets/` stays git-ignored. Add a GitHub remote and push only when you are
ready. The scheduled source-sync workflow is inert with the safe default
`autoSyncFromSource: false`; enable it deliberately only after verifying that the
declared arXiv source should own future content updates.
