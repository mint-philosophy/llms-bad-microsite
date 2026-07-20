import argparse
import hashlib
import json
import re
import unicodedata
from datetime import datetime, timezone
from pathlib import Path

from pypdf import PdfReader


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_CONFIG_PATH = ROOT / "paper.config.json"
OUT_PATH = ROOT / "paper-content.js"
FIGURE_DIR = ROOT / "assets" / "paper-figures"
FIGURE_1_PATH = FIGURE_DIR / "figure-1.png"
FOOTNOTES = []

# Populated from paper.config.json at runtime by load_config(); the parsing
# heuristics below reference these as module globals at call time.
CONFIG = {}
PDF_PATH = None
LATEX_DIR = None
BBL_PATH = None
CITATION_ALIAS_OVERRIDES = {}
FIGURES = []
TABLES = []
SOURCE = {}


def load_config(config_path):
    global CONFIG, PDF_PATH, LATEX_DIR, BBL_PATH
    global CITATION_ALIAS_OVERRIDES, FIGURES, TABLES, SOURCE

    config_path = Path(config_path).resolve()
    if not config_path.exists():
        raise SystemExit(f"Config not found: {config_path}")
    config = json.loads(config_path.read_text(encoding="utf-8"))

    source = config.get("source") or {}
    kind = source.get("kind")
    url = source.get("url")
    if kind not in {"arxiv", "url", "private"}:
        raise SystemExit(
            f"Invalid source.kind '{kind}': expected 'arxiv', 'url', or 'private'."
        )
    if kind in {"arxiv", "url"} and not url:
        raise SystemExit(f"source.kind '{kind}' REQUIRES source.url.")
    if kind == "private" and url:
        raise SystemExit("source.kind 'private' FORBIDS source.url.")

    inputs = config.get("inputs") or {}
    if not inputs.get("pdf") or not inputs.get("latexDir"):
        raise SystemExit("Config inputs.pdf and inputs.latexDir are required.")

    config_root = config_path.parent
    CONFIG = config
    SOURCE = source
    PDF_PATH = (config_root / inputs["pdf"]).resolve()
    LATEX_DIR = (config_root / inputs["latexDir"]).resolve()
    BBL_PATH = LATEX_DIR / inputs.get("bbl", "main.bbl")
    CITATION_ALIAS_OVERRIDES = config.get("citationAliases") or {}
    FIGURES = config.get("figures") or []
    TABLES = config.get("tables") or []
    return config


def compute_source_hash():
    """SHA-256 over extraction inputs (every file under LATEX_DIR + the PDF):
    sorted relative paths, hashing path + raw content. Truncated to 12 hex."""
    files = [path for path in LATEX_DIR.rglob("*") if path.is_file()]
    if PDF_PATH.exists():
        files.append(PDF_PATH)
    base = ROOT
    entries = sorted(files, key=lambda path: str(path.relative_to(base)).replace("\\", "/"))
    digest = hashlib.sha256()
    for path in entries:
        rel = str(path.relative_to(base)).replace("\\", "/")
        digest.update(rel.encode("utf-8"))
        digest.update(path.read_bytes())
    return digest.hexdigest()[:12]


def previous_source_hash():
    if not OUT_PATH.exists():
        return None
    text = OUT_PATH.read_text(encoding="utf-8")
    match = re.search(r'"sourceHash"\s*:\s*"([0-9a-f]+)"', text)
    return match.group(1) if match else None


def build_paper_meta(source_hash):
    meta_source = {"kind": SOURCE.get("kind"), "label": SOURCE.get("label")}
    if SOURCE.get("kind") != "private":
        meta_source["url"] = SOURCE.get("url")
    return {
        "source": meta_source,
        "retrievedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "sourceHash": source_hash,
    }


TRANSLATION = str.maketrans(
    {
        "\u2018": "'",
        "\u2019": "'",
        "\u201c": '"',
        "\u201d": '"',
        "\u2013": "-",
        "\u2014": "-",
        "\u2212": "-",
        "\u2217": "*",
        "\u2022": "-",
        "\u00a7": "Section",
        "\u2265": ">=",
        "\u00e9": "e",
        "\u00e8": "e",
        "\u00f6": "o",
        "\u00a0": " ",
        "\ufb00": "ff",
        "\ufb01": "fi",
        "\ufb02": "fl",
        "\ufb03": "ffi",
        "\ufb04": "ffl",
    }
)


def normalize(text):
    text = text.translate(TRANSLATION)
    text = re.sub(r"[ \t]+", " ", text)
    text = text.replace(" ?", "'")
    text = text.replace("?s", "'s")
    text = text.replace("?t", "'t")
    text = text.replace("?re", "'re")
    text = text.replace("?ve", "'ve")
    text = text.replace("?ll", "'ll")
    text = text.replace("URLhttp", "URL http")
    text = text.replace("URLhttps", "URL https")
    text = text.replace("http: //", "http://")
    text = text.replace("https: //", "https://")
    text = text.replace("http://arxiv.org/ abs/", "http://arxiv.org/abs/")
    text = text.replace("https://arxiv.org/ abs/", "https://arxiv.org/abs/")
    text = re.sub(r"([a-z)])\.([A-Z])", r"\1. \2", text)
    text = re.sub(r"([a-z)])\?([A-Z])", r"\1? \2", text)
    return text.strip()


def slugify(title):
    title = title.lower()
    title = title.replace("&", "and")
    title = re.sub(r"[^a-z0-9]+", "-", title).strip("-")
    return title or "section"


def is_heading(line):
    cleaned = normalize(line)
    if cleaned in {"ABSTRACT", "Abstract", "References"}:
        return ("abstract" if cleaned.lower() == "abstract" else "references", cleaned.title())

    main = re.match(r"^(\d+(?:\.\d+)*)\s+([A-Z][A-Za-z0-9 ,:/&().+-]{2,140})$", cleaned)
    if main:
        title = f"{main.group(1)} {main.group(2)}"
        return (slugify(title), title)

    appendix = re.match(r"^([A-Z](?:\.\d+)*)\s+([A-Z][A-Za-z0-9 ,:/&().+-]{2,140})$", cleaned)
    if appendix:
        title = f"{appendix.group(1)} {appendix.group(2)}"
        return (slugify(title), title)

    return None


def special_case_strings(key):
    values = (CONFIG.get("specialCases") or {}).get(key, [])
    if values is None:
        return []
    if not isinstance(values, list) or any(
        not isinstance(value, str) for value in values
    ):
        raise SystemExit(f"specialCases.{key} must be an array of strings.")
    return values


def should_skip(line):
    cleaned = normalize(line)
    if not cleaned:
        return False
    if cleaned.isdigit():
        return True

    exact_lines = {normalize(value) for value in special_case_strings("skipExactLines")}
    if cleaned in exact_lines:
        return True

    prefixes = [normalize(value) for value in special_case_strings("skipLinePrefixes")]
    return any(cleaned.startswith(prefix) for prefix in prefixes)


def strip_accents(value):
    return "".join(
        char for char in unicodedata.normalize("NFKD", value)
        if not unicodedata.combining(char)
    )


def clean_latex_fragment(value):
    value = re.sub(r"%.*", "", value)
    value = value.replace("\n", " ")
    value = value.replace("~", " ")
    value = value.replace(r"\newblock", " ")
    value = value.replace(r"\penalty0", "")
    value = value.replace("--", "-")
    value = value.replace(r"\&", "&")
    value = value.replace(r"\%", "%")
    value = value.replace(r"\_", "_")
    value = re.sub(r"\\doi\{([^{}]+)\}", r"doi: \1", value)
    for command in ["url", "emph", "textit", "texttt", "textbf", "natexlab"]:
        value = re.sub(rf"\\{command}\{{([^{{}}]*)\}}", r"\1", value)
    value = re.sub(r"\\[A-Za-z]+\{([^{}]*)\}", r"\1", value)
    value = re.sub(r"\\[A-Za-z]+", "", value)
    value = value.replace("{", "").replace("}", "")
    value = re.sub(r"\s+([,.;:)])", r"\1", value)
    value = re.sub(r"([(])\s+", r"\1", value)
    value = re.sub(r"\s+", " ", value)
    value = value.replace("URL http://", "URL http://")
    value = value.replace("URL https://", "URL https://")
    return value.strip()


def citation_label_from_bibitem(optional_arg):
    cleaned = clean_latex_fragment(optional_arg)
    match = re.match(r"^(.*?)\((\d{4}[a-z]?)\)", cleaned)
    if not match:
        return None
    author = match.group(1).strip()
    year = match.group(2).strip()
    author = re.sub(r"\s+", " ", author)
    if not author or not year:
        return None
    return {"author": author, "year": year}


def citation_aliases_for_reference(key, label):
    aliases = []
    if label:
        author = label["author"]
        year = label["year"]
        aliases.extend([
            f"{author}, {year}",
            f"{author} ({year})",
        ])
        accentless_author = strip_accents(author)
        if accentless_author != author:
            aliases.extend([
                f"{accentless_author}, {year}",
                f"{accentless_author} ({year})",
            ])
    aliases.extend(CITATION_ALIAS_OVERRIDES.get(key, []))

    unique = []
    seen = set()
    for alias in aliases:
        normalized_alias = normalize(alias)
        if normalized_alias and normalized_alias not in seen:
            unique.append(normalized_alias)
            seen.add(normalized_alias)
    return unique


def extract_bibliography():
    if not BBL_PATH.exists():
        return [], []

    source = BBL_PATH.read_text(encoding="utf-8")
    pattern = re.compile(
        r"\\bibitem\[(.*?)\]\{([^}]+)\}(.*?)(?=\\bibitem\[|\\end\{thebibliography\})",
        re.DOTALL,
    )
    references = []
    aliases = []
    for match in pattern.finditer(source):
        optional_arg = match.group(1)
        key = match.group(2).strip()
        body = match.group(3)
        label = citation_label_from_bibitem(optional_arg)
        entry = clean_latex_fragment(body)
        reference_id = f"ref-{slugify(key)}"
        references.append({
            "key": key,
            "id": reference_id,
            "label": f"{label['author']}, {label['year']}" if label else key,
            "text": entry,
        })
        for alias in citation_aliases_for_reference(key, label):
            aliases.append({
                "text": alias,
                "refId": reference_id,
                "key": key,
            })

    aliases.sort(key=lambda item: len(item["text"]), reverse=True)
    return references, aliases


def split_paragraph(paragraph):
    labels = special_case_strings("paragraphSplitLabels")
    for label in labels:
        paragraph = paragraph.replace(f" {label}", f"\n{label}")
    paragraph = re.sub(r"\s+(Figure [0-9]+:)", r"\n\1", paragraph)
    paragraph = re.sub(r"\s+(Table [0-9]+:)", r"\n\1", paragraph)

    chunks = [chunk.strip() for chunk in paragraph.split("\n") if chunk.strip()]
    readable = []
    for chunk in chunks:
        if len(chunk) <= 1300 or chunk.startswith("Table "):
            readable.append(chunk)
            continue

        parts = re.split(r"(?<=[.!?])\s+(?=[A-Z][a-z])", chunk)
        current = ""
        for part in parts:
            candidate = f"{current} {part}".strip()
            if len(candidate) > 900 and current:
                readable.append(current)
                current = part
            else:
                current = candidate
        if current:
            readable.append(current)

    return readable


def flush_paragraph(section, lines):
    if not section or not lines:
        return
    paragraph = normalize(" ".join(lines))
    paragraph = re.sub(r"\s+([,.;:)])", r"\1", paragraph)
    paragraph = re.sub(r"([(])\s+", r"\1", paragraph)
    paragraph = paragraph.replace("N= ", "N = ")
    if paragraph:
        section["paragraphs"].extend(split_paragraph(paragraph))
    lines.clear()


def extract_sections():
    reader = PdfReader(str(PDF_PATH))
    sections = []
    current = None
    paragraph_lines = []
    seen_abstract = False

    for page in reader.pages:
        text = page.extract_text() or ""
        previous_blank = False
        for raw_line in text.splitlines():
            line = normalize(raw_line)

            if should_skip(line):
                continue

            heading = is_heading(line)
            if heading:
                seen_abstract = True
                flush_paragraph(current, paragraph_lines)
                section_id, title = heading
                current = {"id": section_id, "title": title, "paragraphs": []}
                sections.append(current)
                previous_blank = False
                continue

            if not seen_abstract:
                continue

            if not line:
                flush_paragraph(current, paragraph_lines)
                previous_blank = True
                continue

            if previous_blank and paragraph_lines:
                flush_paragraph(current, paragraph_lines)

            paragraph_lines.append(line)
            previous_blank = False

    flush_paragraph(current, paragraph_lines)

    return sections


def apply_configured_section_overrides(sections):
    """Apply explicitly configured section corrections.

    Extraction is a no-op here unless specialCases.sectionOverrides is present.
    Missing sections are never appended implicitly: an override must opt in
    with appendIfMissing set to true.
    """
    overrides = (CONFIG.get("specialCases") or {}).get("sectionOverrides", [])
    if overrides is None:
        return sections
    if not isinstance(overrides, list):
        raise SystemExit("specialCases.sectionOverrides must be an array.")

    sections_by_id = {section["id"]: section for section in sections}
    for index, override in enumerate(overrides):
        location = f"specialCases.sectionOverrides[{index}]"
        if not isinstance(override, dict):
            raise SystemExit(f"{location} must be an object.")

        section_id = override.get("id")
        if not isinstance(section_id, str) or not section_id.strip():
            raise SystemExit(f"{location}.id must be a non-empty string.")

        title_supplied = "title" in override
        paragraphs_supplied = "paragraphs" in override
        if not title_supplied and not paragraphs_supplied:
            raise SystemExit(f"{location} must provide title and/or paragraphs.")

        title = override.get("title")
        paragraphs = override.get("paragraphs")
        if title_supplied and (not isinstance(title, str) or not title.strip()):
            raise SystemExit(f"{location}.title must be a non-empty string.")
        if paragraphs_supplied and (
            not isinstance(paragraphs, list)
            or any(not isinstance(paragraph, str) for paragraph in paragraphs)
        ):
            raise SystemExit(f"{location}.paragraphs must be an array of strings.")

        append_if_missing = override.get("appendIfMissing", False)
        if not isinstance(append_if_missing, bool):
            raise SystemExit(f"{location}.appendIfMissing must be true or false.")

        section = sections_by_id.get(section_id)
        if section is None:
            if not append_if_missing:
                raise SystemExit(
                    f"{location} targets missing section {section_id!r}; "
                    "set appendIfMissing to true to append it explicitly."
                )
            if not title_supplied or not paragraphs_supplied:
                raise SystemExit(
                    f"{location} must provide both title and paragraphs when appending."
                )
            section = {"id": section_id, "title": title, "paragraphs": paragraphs}
            sections.append(section)
            sections_by_id[section_id] = section
            continue

        if title_supplied:
            section["title"] = title
        if paragraphs_supplied:
            section["paragraphs"] = paragraphs

    return sections


def extract_figure_one():
    """Copy Figure 1 only when the config names a LaTeX asset explicitly."""
    source_name = (CONFIG.get("specialCases") or {}).get("figure1FromLatexAsset")
    if not source_name:
        return
    if not isinstance(source_name, str):
        raise SystemExit("specialCases.figure1FromLatexAsset must be a string.")

    source = (LATEX_DIR / source_name).resolve()
    latex_root = LATEX_DIR.resolve()
    if source != latex_root and latex_root not in source.parents:
        raise SystemExit(
            "specialCases.figure1FromLatexAsset must stay within inputs.latexDir."
        )
    if not source.is_file():
        raise SystemExit(f"Configured Figure 1 asset not found: {source}")

    FIGURE_DIR.mkdir(parents=True, exist_ok=True)
    FIGURE_1_PATH.write_bytes(source.read_bytes())


def main():
    parser = argparse.ArgumentParser(description="Extract paper content into paper-content.js")
    parser.add_argument(
        "--config",
        default=str(DEFAULT_CONFIG_PATH),
        help="Path to paper.config.json (default: repo root paper.config.json)",
    )
    args = parser.parse_args()
    load_config(args.config)

    previous_hash = previous_source_hash()
    source_hash = compute_source_hash()
    paper_meta = build_paper_meta(source_hash)

    extract_figure_one()
    sections = apply_configured_section_overrides(extract_sections())
    references, citation_aliases = extract_bibliography()
    sections_payload = json.dumps(sections, ensure_ascii=True, indent=2)
    footnotes_payload = json.dumps(FOOTNOTES, ensure_ascii=True, indent=2)
    tables_payload = json.dumps(TABLES, ensure_ascii=True, indent=2)
    figures_payload = json.dumps(FIGURES, ensure_ascii=True, indent=2)
    references_payload = json.dumps(references, ensure_ascii=True, indent=2)
    citation_aliases_payload = json.dumps(citation_aliases, ensure_ascii=True, indent=2)
    meta_payload = json.dumps(paper_meta, ensure_ascii=True, indent=2)
    OUT_PATH.write_text(
        "window.PAPER_SECTIONS = " + sections_payload + ";\n"
        + "window.PAPER_FOOTNOTES = " + footnotes_payload + ";\n"
        + "window.PAPER_TABLES = " + tables_payload + ";\n"
        + "window.PAPER_FIGURES = " + figures_payload + ";\n"
        + "window.PAPER_REFERENCES = " + references_payload + ";\n"
        + "window.PAPER_CITATION_ALIASES = " + citation_aliases_payload + ";\n"
        + "window.PAPER_META = " + meta_payload + ";\n",
        encoding="utf-8",
    )
    print(f"Wrote {OUT_PATH} with {len(sections)} sections and {len(references)} references.")

    if previous_hash is None:
        hash_status = "no previous PAPER_META (first emission)"
    elif previous_hash == source_hash:
        hash_status = f"unchanged since last run ({previous_hash})"
    else:
        hash_status = f"CHANGED (was {previous_hash}, now {source_hash})"

    print("--- source metadata ---")
    print(f"  source kind : {SOURCE.get('kind')}")
    print(f"  source label: {SOURCE.get('label')}")
    if SOURCE.get("kind") != "private":
        print(f"  source url  : {SOURCE.get('url')}")
    print(f"  retrievedAt : {paper_meta['retrievedAt']}")
    print(f"  sourceHash  : {source_hash}")
    print(f"  hash status : {hash_status}")


if __name__ == "__main__":
    main()
