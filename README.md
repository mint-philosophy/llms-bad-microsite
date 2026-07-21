# Are LLMs Bad at Moral Reasoning? — microsite

A static, single-paper microsite for **_Are LLMs Bad at Moral Reasoning?_** (Menghang Zhu and Seth Lazar),
built by the [MINT Lab](https://www.mintresearch.org).

The site renders the paper as a readable web page (sections, figures, tables,
references) from content extracted directly out of the paper's source, with
machine-stamped provenance so a reader can see exactly which version of the source
the page was built from and when.

Source of record: [arXiv](https://arxiv.org/abs/2606.11635).

---

## Automatic source sync

The template starts new sites with automatic source updates off. This repository
has deliberately enabled its scheduled arXiv sync because arXiv is the
authoritative source of record.

The repository includes a scheduled GitHub Action
(`.github/workflows/sync-from-source.yml`) that can check arXiv once a day. When
explicitly enabled, it downloads the current artifacts, regenerates the page, and
— only if the source actually changed — commits the update. On a normal day it
finds the source unchanged and does nothing.

The whole thing is gated by one conspicuous flag in `paper.config.json`, sitting
right under the `source` block:

```json
"autoSyncFromSource": true,
```

| `autoSyncFromSource` | Behaviour |
|:---|:---|
| `false` (safe default) | **Auto-sync is off.** The scheduled workflow does nothing. Review and regenerate content manually while setting up the site, and keep this value for a newer local draft, private manuscript, or any non-arXiv source of truth. |
| `true` (deliberate opt-in) | The declared arXiv version is authoritative. The daily workflow may update committed content when that source changes. Enable this only after reviewing the generated site. |

For this repository, leave it `true` while arXiv remains authoritative. Set it to
`false` if a human-managed draft or another source becomes authoritative. That
one switch decides whether the scheduled sync or a human owns content updates.

> **`source.kind: "private"` ⇒ `autoSyncFromSource: false`.** A private source has
> nothing on arXiv to fetch, so auto-sync has nothing to do. The workflow already
> gates on `source.kind == "arxiv"` and would no-op regardless, but set the flag to
> `false` explicitly so the intent is unambiguous: a human owns this content.

> Every microsite built from this template carries this same flag and starts at
> `false`. If you are looking at a sibling site and wondering whether it
> auto-updates, check `autoSyncFromSource` in its `paper.config.json`.

### Manual regeneration (when `autoSyncFromSource` is `false`, or any time)

The extractor reads whatever is in `paper-assets/` — it does not go to the
network. To rebuild from a source of your choosing:

1. Put the source in `paper-assets/` matching the paths declared in
   `paper.config.json` → `inputs`:
   - `inputs.pdf`
   - `inputs.latexDir` (containing `main.tex`, `main.bbl`, figure assets, etc.)
2. Regenerate:
   ```bash
   pip install pypdf pillow
   python3 scripts/extract_paper.py
   ```
   This rewrites `paper-content.js` (including `PAPER_META` with a fresh
   `sourceHash` and `retrievedAt`) and copies explicitly configured figure assets.
   It never guesses a figure from an embedded PDF image.
3. If a figure came out larger than the committed version, re-encode it
   optimized (Pillow, `optimize=True`) so you never commit an unoptimized figure —
   `scripts/sync_from_source.py` does this automatically; by hand it's a one-liner
   with Pillow.
4. Commit the regenerated `paper-content.js` (and any changed figures).

You can also run the full sync pipeline (download + extract + compare + optimize)
on any machine:

```bash
python3 scripts/sync_from_source.py    # exit 0 = in sync, 10 = updated, >0 = error
```

It respects the `autoSyncFromSource` flag and `source.kind`, so with the flag
`false` it exits immediately without touching anything.

---

## Architecture

Paper content is driven by generated data; the shared MINT shell is inherited
through browser contracts, with a versioned contract for global navigation:

- **`paper.config.json`** — the hand-edited, per-paper metadata. Title, authors,
  the `source` declaration (`kind`/`label`/`url`/`id`), the `autoSyncFromSource`
  flag, input paths, figure/table/citation definitions, and explicit extraction
  corrections. Nothing here is machine-overwritten except the `source.id` version
  string on an auto-sync update.
- **`paper-assets/`** — the raw source (arXiv PDF + LaTeX). **Git-ignored**, so CI
  does not treat local artifacts as committed source. Locally it holds your
  working copy; the optional source-sync downloads fresh artifacts when enabled.
- **`scripts/extract_paper.py`** — reads the config + assets and generates
  `paper-content.js`. Its default path is paper-agnostic. Exceptional cleanup is
  declared in `specialCases`, using `skipExactLines`, `skipLinePrefixes`,
  `paragraphSplitLabels`, or explicit `sectionOverrides`; the extractor does not
  silently inject paper-specific sections or guess a PDF figure. Alongside the
  content it emits `window.PAPER_META`:

  ```js
  window.PAPER_META = {
    source: { kind, label, url },       // url omitted when kind == "private"
    retrievedAt: "2026-07-13T01:45:00Z", // when extraction ran (UTC)
    sourceHash: "9656aea8117c"           // 12-hex SHA-256 over the source inputs
  };
  ```

  `sourceHash` is a truncated SHA-256 over every file under `inputs.latexDir` plus
  the PDF (sorted relative path + content). It identifies the exact source version
  publicly without revealing anything about a private source, and it drives **drift
  detection**: the extractor reports whether the hash is unchanged or changed vs
  the previous `PAPER_META`. That comparison is what the auto-sync workflow uses to
  decide "in sync" vs "update".
- **`scripts/sync_from_source.py`** — the substance behind the workflow:
  check-flag → download → extract → compare → optimize figures → update version id.
  Distinct exit codes (`0`/`10`/`>0`) let the thin workflow decide whether to
  commit.
- **Inherited MINT banner and sidebar** — `index.html` loads the banner and the
  versioned primary navigation from `mintresearch.org`. The paper supplies only its
  local injection beneath `microsites`: paper slug/current id, page label,
  `href: "#top"`, and section list. That same section data instantiates the fixed
  sidebar branch and its degraded fallback.
  Global labels and URLs are not copied into this repository. At runtime the active
  paper and its outline appear before the canonical sibling microsites, without a
  separate “On this page” heading.
- **`index.html` / `script.js` / `styles.css` / `theme.css`** — the paper-owned
  static shell and local theme. `script.js` reads the generated globals and
  renders the page, including the **Source** block in About. This site uses a
  bespoke two-state scroll-animated hero contrasting human-made MoReBench rubrics
  with LLM-created rubrics, with a reduced-motion fallback. The template's generic
  opt-in recipe remains in `examples/scrolling-hero/`.
- **Semantic typography** — `--font-prose` is Newsreader for sustained body text
  and references, the paper title, authors, and affiliations, matching Blind
  Refusal; `--font-ui` is JetBrains Mono for the hero display, navigation,
  controls, compact metadata, code, and data. `--font-display` aliases the UI
  face for hero titles. Future paper-specific CSS should use these roles rather
  than assigning fonts ad hoc.

Build order: edit `paper.config.json` and/or `paper-assets/` → run
`extract_paper.py` → open `index.html`.

Before previewing, run `node scripts/check_site_contracts.mjs` to catch copied or
duplicate banner assets, stale demo machinery, broken local anchors, an unsafe
sync configuration, or typography-role drift. The check supports both the
uninstantiated template and a generated paper site. The accompanying
`check-template.yml` workflow also runs the JavaScript/Python syntax and extractor
unit checks on GitHub.

---

## Local preview

No build server needed — it's a static site. Serve the directory and open it:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

(Opening `index.html` via `file://` mostly works, but a local HTTP server avoids
browser restrictions on loading the generated `paper-content.js`.)

---

## Template note

This site was built from **`microsite-template`**. Every per-paper microsite carries
its own `paper.config.json` + `paper-assets/`, the generic extractor, and the
optional source-sync workflow, while inheriting the MINT banner and global sidebar
contracts. The template retains the safe `false` default for new sites; this
repository is deliberately opted in while arXiv remains authoritative. See
`INSTANTIATE.md` in the template for the full build-from-scratch procedure.
