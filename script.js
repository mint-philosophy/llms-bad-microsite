const mobileMenuBtn = document.getElementById("mobileMenuBtn");
const sidebar = document.getElementById("sidebar");
const mobileOverlay = document.getElementById("mobileOverlay");
const sidebarToggle = document.getElementById("sidebarToggle");
const banner = document.querySelector(".top-banner");
const searchTrigger = document.getElementById("searchTrigger");
const searchOverlay = document.getElementById("searchOverlay");
const searchInput = document.getElementById("searchInput");
const searchResults = document.getElementById("searchResults");
const paperText = document.getElementById("paperText");
const paperFootnotes = document.getElementById("paperFootnotes");
const readingLayout = document.querySelector(".reading-layout");
const rightRail = document.querySelector(".right-rail");
const figureNoteLinks = document.querySelector(".figure-note-links");
const fallbackOutlineMount = document.querySelector("[data-nav-fallback-outline]");
const backToTextCue = document.getElementById("backToTextCue");
const scrollHero = document.querySelector("[data-scroll-hero]");
const reducedHeroMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const PAPER_RAIL_COLLAPSE_WIDTH = 1280;
let citationReturnTarget = null;
let citationReturnScrollY = 0;
let heroFrame = 0;
let heroProgress = 0;

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderConfiguredOutline(target) {
  const configuredSections = window.MintSiteNavConfig?.local?.sections;
  if (!target || !Array.isArray(configuredSections)) return;

  target.replaceChildren();

  function appendSections(sections, depth = 0) {
    sections.forEach((section, index) => {
      if (!section?.href || !section?.label) return;

      const children = Array.isArray(section.children) ? section.children : [];
      const last = index === sections.length - 1;
      const link = document.createElement("a");
      const mark = document.createElement("span");
      link.href = section.href;
      mark.className = "nav-mark";
      mark.setAttribute("aria-hidden", "true");

      link.className = `nav-link nav-section sub-link${depth ? " nav-subsection" : ""}`;
      link.setAttribute("data-page-anchor", "");
      link.setAttribute("data-nav-depth", String(depth + 2));
      mark.textContent = last ? "└──" : "├──";

      link.append(mark, document.createTextNode(section.label));
      target.appendChild(link);
      if (children.length > 0) appendSections(children, depth + 1);
    });
  }

  appendSections(configuredSections);
}

renderConfiguredOutline(fallbackOutlineMount);

function paragraphClass(paragraph) {
  if (/^Figure \d+:/.test(paragraph)) return "figure-caption";
  if (/^Table \d+:/.test(paragraph)) return "table-caption";
  if (/^[-][A-Za-z]/.test(paragraph)) return "list-like";
  return "";
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function linkifyUrls(value) {
  return value.replace(/https?:\/\/[^\s<]+/g, (match) => {
    const trailing = match.match(/[).,;:]+$/)?.[0] || "";
    const href = trailing ? match.slice(0, -trailing.length) : match;
    return `<a href="${href}" target="_blank" rel="noreferrer">${href}</a>${trailing}`;
  });
}

const citationAliases = Array.isArray(window.PAPER_CITATION_ALIASES)
  ? window.PAPER_CITATION_ALIASES
  : [];

function linkifyCitations(value) {
  return citationAliases.reduce((html, alias) => {
    if (!alias?.text || !alias?.refId) return html;
    const escapedAlias = escapeRegExp(escapeHtml(alias.text));
    const pattern = new RegExp(`(^|[^A-Za-z0-9])(${escapedAlias})(?=$|[^A-Za-z0-9])`, "g");
    return html.replace(pattern, (match, prefix, citation) => {
      return `${prefix}<a class="citation-link" href="#${escapeHtml(alias.refId)}">${citation}</a>`;
    });
  }, value);
}

function linkifyText(value) {
  const escaped = escapeHtml(value);
  return linkifyCitations(linkifyUrls(escaped));
}

const figuresByCaption = new Map(
  Array.isArray(window.PAPER_FIGURES)
    ? window.PAPER_FIGURES.map((figure) => [figure.captionPrefix, figure])
    : []
);

const tablesByCaption = new Map(
  Array.isArray(window.PAPER_TABLES)
    ? window.PAPER_TABLES.map((table) => [table.captionPrefix, table])
    : []
);

function renderPaperFootnotes() {
  if (!paperFootnotes || !Array.isArray(window.PAPER_FOOTNOTES)) return;

  const notes = window.PAPER_FOOTNOTES;
  paperFootnotes.hidden = notes.length === 0;
  paperFootnotes.innerHTML = notes.map((note) => `
    <p><sup>${escapeHtml(note.marker)}</sup> ${linkifyText(note.text)}</p>
  `).join("");
}

function figureDomId(figure) {
  return String(figure?.label || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function renderFigure(figure, caption) {
  const figureId = figureDomId(figure);
  const id = figureId ? ` id="${escapeHtml(figureId)}"` : "";
  return `
    <figure${id} class="paper-figure">
      <a class="paper-figure-link" href="${escapeHtml(figure.src)}" target="_blank" rel="noreferrer" aria-label="Open ${escapeHtml(figure.label)} full size">
        <img src="${escapeHtml(figure.src)}" alt="${escapeHtml(figure.alt)}">
      </a>
      <figcaption>${linkifyText(caption)}</figcaption>
      <a class="figure-open" href="${escapeHtml(figure.src)}" target="_blank" rel="noreferrer">open full size</a>
    </figure>
  `;
}

function renderFigureNoteLinks() {
  if (!figureNoteLinks) return;

  const seenIds = new Set();
  const figures = Array.isArray(window.PAPER_FIGURES)
    ? window.PAPER_FIGURES.filter((figure) => {
        const id = figureDomId(figure);
        if (!figure?.label || !id || seenIds.has(id) || !document.getElementById(id)) return false;
        seenIds.add(id);
        return true;
      })
    : [];

  figureNoteLinks.replaceChildren();
  figureNoteLinks.hidden = figures.length === 0;
  if (!figures.length) return;

  const paragraph = document.createElement("p");
  figures.forEach((figure, index) => {
    if (index > 0) paragraph.append(document.createTextNode(" / "));
    const link = document.createElement("a");
    link.href = `#${figureDomId(figure)}`;
    link.textContent = figure.label;
    paragraph.append(link);
  });
  figureNoteLinks.append(paragraph);
}

function renderTable(table) {
  const headers = table.headers.map((header) => `<th scope="col">${escapeHtml(header)}</th>`).join("");
  const rows = table.rows.map((row) => `
    <tr>
      ${row.map((cell, index) => index === 0
        ? `<th scope="row">${escapeHtml(cell)}</th>`
        : `<td>${escapeHtml(cell)}</td>`).join("")}
    </tr>
  `).join("");

  return `
    <figure class="paper-table">
      <figcaption>${escapeHtml(table.caption)}</figcaption>
      <div class="table-scroll" tabindex="0" aria-label="${escapeHtml(table.label)} table">
        <table>
          <thead><tr>${headers}</tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </figure>
  `;
}

function renderReferences(section) {
  const references = Array.isArray(window.PAPER_REFERENCES) && window.PAPER_REFERENCES.length
    ? window.PAPER_REFERENCES
    : (section.paragraphs || []).map((entry, index) => ({
        id: `ref-${index + 1}`,
        text: entry,
      }));

  return `<ol class="reference-list">${references.map((reference) => {
    const id = reference.id ? ` id="${escapeHtml(reference.id)}"` : "";
    return `<li${id}>${linkifyUrls(escapeHtml(reference.text || ""))}</li>`;
  }).join("")}</ol>`;
}

function sectionNumber(section) {
  const title = section.title || "";
  const numericMatch = title.match(/^(\d+(?:\.\d+)*)\b/);
  const appendixMatch = title.match(/^([A-Z](?:\.\d+)*)\b/);

  if (section.id === "abstract") return "00";
  if (section.id === "references") return "refs";
  if (numericMatch) {
    const parts = numericMatch[1].split(".");
    return [parts[0].padStart(2, "0"), ...parts.slice(1)].join(".");
  }
  if (appendixMatch) return appendixMatch[1];
  return "";
}

function isAppendixSection(section) {
  return /^[A-Z](?:\b|\.)/.test(section.title || "");
}

function renderPaperSections() {
  if (!paperText || !Array.isArray(window.PAPER_SECTIONS)) return;

  let appendixStarted = false;
  paperText.innerHTML = window.PAPER_SECTIONS.map((section, index) => {
    const appendixSection = isAppendixSection(section);
    const appendixDivider = appendixSection && !appendixStarted
      ? `
        <section class="appendix-divider" id="appendix" aria-labelledby="appendix-title">
          <div class="section-num">appendix</div>
          <h2 id="appendix-title">Appendix</h2>
        </section>
      `
      : "";

    if (appendixSection) appendixStarted = true;

    const renderedTables = new Set();
    const renderedFigures = new Set();
    const sectionTables = Array.from(tablesByCaption.values()).filter((table) => table.sectionId === section.id);
    const sectionFigures = Array.from(figuresByCaption.values()).filter((figure) => figure.sectionId === section.id);

    const extractedBody = section.id === "references"
      ? renderReferences(section)
      : section.paragraphs.map((paragraph) => {
          const table = Array.from(tablesByCaption.entries()).find(([captionPrefix]) => {
            return paragraph.startsWith(captionPrefix);
          })?.[1];

          if (table) {
            if (table.sectionId !== section.id) return "";
            renderedTables.add(table.label);
            return renderTable(table);
          }

          const figure = Array.from(figuresByCaption.entries()).find(([captionPrefix]) => {
            return paragraph.startsWith(captionPrefix);
          })?.[1];

          if (figure) {
            if (figure.sectionId !== section.id) return "";
            renderedFigures.add(figure.label);
            return renderFigure(figure, paragraph);
          }

          const klass = paragraphClass(paragraph);
          const classAttr = klass ? ` class="${klass}"` : "";
          return `<p${classAttr}>${linkifyText(paragraph)}</p>`;
        }).join("");

    const remainingAssets = [
      ...sectionTables
        .filter((table) => !renderedTables.has(table.label))
        .map(renderTable),
      ...sectionFigures
        .filter((figure) => !renderedFigures.has(figure.label))
        .map((figure) => renderFigure(figure, figure.caption || figure.label))
    ].join("");
    const sectionBody = extractedBody + remainingAssets;

    return `
      ${appendixDivider}
      <section id="${escapeHtml(section.id)}" class="paper-section extracted-section${appendixSection ? " appendix-section" : ""}">
        <div class="section-num">${escapeHtml(sectionNumber(section))}</div>
        <h2>${escapeHtml(section.title)}</h2>
        ${sectionBody}
      </section>
    `;
  }).join("");
}

function renderAboutSource() {
  const aboutSource = document.getElementById("aboutSource");
  if (!aboutSource) return;

  const meta = window.PAPER_META;
  const source = meta && meta.source;
  if (!source) {
    aboutSource.hidden = true;
    return;
  }

  let lead;
  if (source.kind === "private") {
    const version = meta.sourceHash ? ` (version ${escapeHtml(meta.sourceHash)})` : "";
    lead = `This article is based on a privately provided source${version}.`;
  } else {
    const label = escapeHtml(source.label || source.kind || "the original source");
    const url = source.url || "";
    const link = url
      ? `<a href="${escapeHtml(url)}" target="_blank" rel="noreferrer">${escapeHtml(url)}</a>`
      : "";
    lead = `This article is based on the version hosted at ${label}, url: ${link}`;
  }

  let updated = "";
  if (meta.retrievedAt) {
    const date = new Date(meta.retrievedAt);
    if (!Number.isNaN(date.getTime())) {
      const formatted = date.toLocaleString(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short"
      });
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const zoneSuffix = timeZone ? ` (${escapeHtml(timeZone)})` : "";
      updated = `<p>Last updated from that source at ${escapeHtml(formatted)}${zoneSuffix}</p>`;
    }
  }

  aboutSource.innerHTML = `<p>${lead}</p>${updated}`;
}

renderPaperFootnotes();
renderPaperSections();
renderFigureNoteLinks();
renderAboutSource();

document.addEventListener("click", (event) => {
  const citationLink = event.target.closest("a.citation-link");
  if (!citationLink || !backToTextCue) return;

  citationReturnTarget = citationLink;
  citationReturnScrollY = window.scrollY;
  window.setTimeout(() => {
    backToTextCue.hidden = false;
  }, 80);
});

backToTextCue?.addEventListener("click", () => {
  if (citationReturnTarget?.isConnected) {
    citationReturnTarget.scrollIntoView({ block: "center" });
    citationReturnTarget.focus({ preventScroll: true });
  } else {
    window.scrollTo({ top: citationReturnScrollY, behavior: "smooth" });
  }

  if (window.location.hash.startsWith("#ref-")) {
    history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
  }
  backToTextCue.hidden = true;
});

function scrollToCurrentHash() {
  const params = new URLSearchParams(window.location.search);
  const id = params.get("section") || window.location.hash.slice(1);
  if (!id) return;
  const target = document.getElementById(decodeURIComponent(id));
  if (target) {
    target.scrollIntoView({ block: "start" });
    const applyHashActive = () => {
      updateStatus();
      const activeHref = target.id.startsWith("ref-") ? "#references" : `#${target.id}`;
      document.querySelectorAll(".nav-link").forEach((link) => {
        const active = link.getAttribute("href") === activeHref;
        link.classList.toggle("active", active);
        if (active) link.classList.remove("active-parent");
      });
    };
    setTimeout(applyHashActive, 0);
    setTimeout(applyHashActive, 120);
    setTimeout(applyHashActive, 900);
  }
}

if (window.location.hash || window.location.search) {
  setTimeout(scrollToCurrentHash, 0);
}

const generatedSearchItems = Array.isArray(window.PAPER_SECTIONS)
  ? window.PAPER_SECTIONS.map((section) => ({
      title: section.title,
      desc: "Extracted paper section",
      href: `#${section.id}`
    }))
  : [];

const searchIndex = [
  { title: "Paper", desc: "Title, authors, arXiv, PDF, GitHub", href: "#paper" },
  { title: "About", desc: "Site credit and citation", href: "#about-site" },
  ...generatedSearchItems
];

function closeMobileMenu() {
  sidebar?.classList.remove("open");
  mobileOverlay?.classList.remove("open");
}

mobileMenuBtn?.addEventListener("click", () => {
  sidebar?.classList.toggle("open");
  mobileOverlay?.classList.toggle("open");
});

mobileOverlay?.addEventListener("click", closeMobileMenu);
sidebar?.addEventListener("click", (event) => {
  if (event.target instanceof Element && event.target.closest("a")) closeMobileMenu();
});

window.addEventListener("load", () => {
  updateNotesRail();
  setTimeout(scrollToCurrentHash, 50);
});

function setRailVariable(name, value) {
  document.documentElement.style.setProperty(name, `${Math.round(value)}px`);
}

function measureRightRail() {
  if (!rightRail) return null;
  const notesWereFixed = document.body.classList.contains("paper-notes-fixed");
  if (notesWereFixed) document.body.classList.remove("paper-notes-fixed");

  const rightRect = rightRail.getBoundingClientRect();

  if (notesWereFixed) document.body.classList.add("paper-notes-fixed");

  return rightRect;
}

function updateNotesRail() {
  if (!readingLayout || !rightRail || window.innerWidth <= PAPER_RAIL_COLLAPSE_WIDTH) {
    document.body.classList.remove("paper-notes-fixed");
    return;
  }

  const bannerHeight = banner ? banner.getBoundingClientRect().height : 0;
  const statusHeight = document.querySelector(".statusline")?.getBoundingClientRect().height || 0;
  const top = Math.max(18, bannerHeight + 18);
  const height = Math.max(220, window.innerHeight - top - statusHeight - 18);
  const layoutRect = readingLayout.getBoundingClientRect();
  const shouldFixNotes = layoutRect.top <= top && layoutRect.bottom >= top + height;

  if (layoutRect.bottom <= 0) {
    document.body.classList.remove("paper-notes-fixed");
    return;
  }

  const rightRect = measureRightRail();
  if (!rightRect) return;

  setRailVariable("--paper-rail-top", top);
  setRailVariable("--paper-rail-height", height);
  setRailVariable("--right-rail-left", rightRect.left);
  setRailVariable("--right-rail-width", rightRect.width);

  document.body.classList.toggle("paper-notes-fixed", shouldFixNotes);
}

if (localStorage.getItem("sidebar-collapsed") === "1") {
  document.body.classList.add("sidebar-collapsed");
  if (sidebarToggle) sidebarToggle.textContent = "»";
}

sidebarToggle?.addEventListener("click", () => {
  const collapsed = document.body.classList.toggle("sidebar-collapsed");
  sidebarToggle.textContent = collapsed ? "»" : "«";
  localStorage.setItem("sidebar-collapsed", collapsed ? "1" : "0");
  setTimeout(() => {
    updateNotesRail();
    refreshHeroGeometry();
  }, 350);
});

function openSearch() {
  searchOverlay?.classList.add("open");
  renderSearchResults("");
  searchInput?.focus();
}

function closeSearch() {
  searchOverlay?.classList.remove("open");
}

function renderSearchResults(query) {
  if (!searchResults) return;
  const q = query.trim().toLowerCase();
  const hits = searchIndex.filter((item) => {
    return !q || item.title.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q);
  });

  searchResults.innerHTML = hits.map((item) => `
    <a class="sr-item" href="${item.href}">
      <div class="sr-title">${item.title}</div>
      <div class="sr-desc">${item.desc}</div>
    </a>
  `).join("");

  searchResults.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", closeSearch);
  });
}

searchTrigger?.addEventListener("click", openSearch);
searchOverlay?.addEventListener("click", (event) => {
  if (event.target === searchOverlay) closeSearch();
});
searchInput?.addEventListener("input", () => renderSearchResults(searchInput.value));

document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    if (searchOverlay?.classList.contains("open")) {
      closeSearch();
    } else {
      openSearch();
    }
  }

  if (event.key === "Escape") {
    closeSearch();
  }
});

const statusSection = document.getElementById("statusSection");
const statusSectionTop = document.getElementById("statusSectionTop");
const statusBar = document.getElementById("statusBar");
const statusPct = document.getElementById("statusPct");
const tokenDisplay = document.getElementById("tokenDisplay");
let pageAnchorLinks = [];
let currentMicrositeLeaf = null;
let appendixAnchor = null;
const sections = Array.from(document.querySelectorAll("section[id]"));
const barLength = 16;
const mainEl = document.querySelector("main");
const totalChars = mainEl ? mainEl.textContent.length : 0;

function refreshSharedNavigation() {
  pageAnchorLinks = Array.from(document.querySelectorAll("[data-page-anchor]"));
  currentMicrositeLeaf = document.querySelector("[data-microsite-current]");
  appendixAnchor = pageAnchorLinks.find((link) => link.getAttribute("href") === "#appendix") || null;
}

refreshSharedNavigation();
document.addEventListener("mint-site-nav:rendered", () => {
  refreshSharedNavigation();
  updateStatus();
});

function groupedHref(id, links) {
  const exact = `#${id}`;
  if (links.some((link) => link.getAttribute("href") === exact)) return exact;
  const prefix = id.match(/^([0-9]+|[a-z])(?:-|$)/i)?.[1]?.toLowerCase();
  if (prefix) {
    const grouped = links.find((link) => {
      const href = link.getAttribute("href") || "";
      return new RegExp(`^#${prefix}(?:-|$)`, "i").test(href);
    });
    if (grouped) return grouped.getAttribute("href");
  }
  if (id === "about-site") return "#about-site";
  return exact;
}

function updateStatus() {
  updateNotesRail();

  const scrollable = document.documentElement.scrollHeight - window.innerHeight;
  const ratio = scrollable > 0 ? Math.min(window.scrollY / scrollable, 1) : 0;
  const pct = Math.round(ratio * 100);
  const filled = Math.round(ratio * barLength);
  const empty = barLength - filled;

  if (statusBar) {
    statusBar.innerHTML = "▓".repeat(filled) + `<span class="bar-empty">${"░".repeat(empty)}</span>`;
  }

  if (statusPct) {
    statusPct.textContent = `${pct}%`;
  }

  if (tokenDisplay && totalChars > 0) {
    const tokens = Math.round((totalChars * ratio) / 4);
    const tokenText = tokens >= 1000 ? `${(tokens / 1000).toFixed(1)}k` : String(tokens);
    tokenDisplay.innerHTML = `<span class="arrow">down</span> ${tokenText} tokens`;
  }

  let current = sections[0]?.id || "top";
  const sectionScrollMargin = sections.reduce((largest, section) => {
    return Math.max(largest, parseFloat(getComputedStyle(section).scrollMarginTop) || 0);
  }, 0);
  const documentScrollPadding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  const activationLine = Math.max(180, sectionScrollMargin + documentScrollPadding + 2);
  sections.forEach((section) => {
    if (section.getBoundingClientRect().top <= activationLine) {
      current = section.id;
    }
  });

  if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4) {
    current = sections[sections.length - 1]?.id || current;
  }

  if (window.location.hash.startsWith("#ref-")) {
    current = "references";
  }

  if (statusSection) {
    statusSection.textContent = current;
  }

  if (statusSectionTop) {
    statusSectionTop.textContent = current;
  }

  const navHref = groupedHref(current, pageAnchorLinks);

  pageAnchorLinks.forEach((link) => {
    link.classList.toggle("active", link.getAttribute("href") === navHref);
    if (link !== appendixAnchor) link.classList.remove("active-parent");
  });
  currentMicrositeLeaf?.classList.add("active-parent");
  appendixAnchor?.classList.toggle(
    "active-parent",
    /^(appendix|[a-z](?:-|$))/i.test(current)
  );

}

function clamp01(value) {
  return Math.min(1, Math.max(0, value));
}

function smoothstep(start, end, value) {
  const amount = clamp01((value - start) / Math.max(0.0001, end - start));
  return amount * amount * (3 - 2 * amount);
}

function positionRubricSources(progress) {
  const sourceRow = document.querySelector(".rubric-source-row");
  const targetPanel = document.querySelector(".rubric-list");
  const human = document.querySelector(".source-human");
  const paper = document.querySelector(".source-llm");
  const authorArrow = sourceRow?.querySelector(".rubric-author-arrow");
  const humanSprite = human?.querySelector(".source-sprite");
  const paperSprite = paper?.querySelector(".source-sprite");
  if (!sourceRow || !targetPanel || !human || !paper || !authorArrow || !humanSprite || !paperSprite) return;

  human.style.transform = "none";
  paper.style.transform = "none";

  const rowRect = sourceRow.getBoundingClientRect();
  const panelRect = targetPanel.getBoundingClientRect();
  const humanSpriteRect = humanSprite.getBoundingClientRect();
  const paperSpriteRect = paperSprite.getBoundingClientRect();
  const rubricCenter = panelRect.left + panelRect.width / 2;
  authorArrow.style.left = `${rubricCenter - rowRect.left}px`;
  const humanBase = rubricCenter - (humanSpriteRect.left + humanSpriteRect.width / 2);
  const paperEnd = rubricCenter - (paperSpriteRect.left + paperSpriteRect.width / 2);
  const travel = Math.min(230, Math.max(112, rowRect.width * 0.255));
  const humanX = humanBase - travel * progress;
  const paperX = paperEnd + travel * (1 - progress);

  human.style.transform = `translate3d(${humanX}px, 0, 0)`;
  human.style.opacity = String(1 - progress * 0.5);
  paper.style.transform = `translate3d(${paperX}px, 0, 0)`;
  paper.style.opacity = String(progress);
  paper.style.pointerEvents = progress > 0.05 ? "auto" : "none";
  paper.setAttribute("aria-hidden", progress > 0.05 ? "false" : "true");
}

function positionFactsLabel() {
  const label = document.querySelector(".pipeline-stage-facts .pipeline-label");
  const shapes = Array.from(document.querySelectorAll(".fact-row img"));
  if (!label || !shapes.length) return;

  label.style.transform = "none";
  const shapeRects = shapes.map((shape) => shape.getBoundingClientRect());
  const footprintLeft = Math.min(...shapeRects.map((rect) => rect.left));
  const footprintRight = Math.max(...shapeRects.map((rect) => rect.right));
  const footprintCenter = (footprintLeft + footprintRight) / 2;
  const labelRect = label.getBoundingClientRect();
  const labelCenter = labelRect.left + labelRect.width / 2;
  label.style.transform = `translateX(${footprintCenter - labelCenter}px)`;
}

function positionFactLines() {
  const factRows = [...document.querySelectorAll(".fact-row")];
  const rubricBoxes = [...document.querySelectorAll(".rubric-box")];

  factRows.forEach((row, index) => {
    const box = rubricBoxes[index];
    if (!box) return;

    const rowRect = row.getBoundingClientRect();
    const boxRect = box.getBoundingClientRect();
    row.style.setProperty("--fact-line-right", `${rowRect.right - boxRect.left}px`);
  });
}

function updateScrollHero() {
  heroFrame = 0;
  if (!scrollHero) return;

  const bannerHeight = banner?.getBoundingClientRect().height || 0;
  const statusHeight = document.querySelector(".statusline")?.getBoundingClientRect().height || 0;
  const viewportHeight = Math.max(1, window.innerHeight - bannerHeight - statusHeight);
  const distance = Math.max(1, scrollHero.offsetHeight - viewportHeight);
  heroProgress = reducedHeroMotion.matches
    ? 1
    : clamp01(window.scrollY / distance);
  const sourceProgress = smoothstep(0.24, 0.72, heroProgress);

  scrollHero.style.setProperty("--hero-progress", heroProgress.toFixed(4));
  scrollHero.style.setProperty("--source-progress", sourceProgress.toFixed(4));
  scrollHero.dataset.demoFrame = sourceProgress < 0.02
    ? "morebench"
    : sourceProgress > 0.98
      ? "paper"
      : "transition";

  positionFactsLabel();
  positionFactLines();
  positionRubricSources(sourceProgress);
}

function refreshHeroGeometry() {
  if (!heroFrame) heroFrame = window.requestAnimationFrame(updateScrollHero);
}

window.addEventListener("scroll", () => {
  updateStatus();
  refreshHeroGeometry();
}, { passive: true });
window.addEventListener("resize", () => {
  updateNotesRail();
  updateStatus();
  refreshHeroGeometry();
});
window.addEventListener("load", refreshHeroGeometry);
document.fonts?.ready.then(refreshHeroGeometry);
reducedHeroMotion.addEventListener?.("change", refreshHeroGeometry);
document.querySelectorAll(".source-sprite").forEach((sprite) => {
  if (!sprite.complete) sprite.addEventListener("load", refreshHeroGeometry, { once: true });
});
updateStatus();
refreshHeroGeometry();
