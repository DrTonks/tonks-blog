#!/usr/bin/env python3
"""Build independent WOFF2 subsets for decorative text and article prose."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import tempfile
import unicodedata
import urllib.request
import zipfile
from html.parser import HTMLParser
from pathlib import Path

try:
    import fontTools
    from fontTools import subset
except ImportError as error:
    raise SystemExit(
        "Font build dependencies are missing. Install them with: "
        "python -m pip install -r requirements-font.txt"
    ) from error

PROJECT_ROOT = Path(__file__).resolve().parents[1]
PUBLIC_FONTS = PROJECT_ROOT / "public" / "assets" / "font"
CACHE_DIR = PROJECT_ROOT / ".cache" / "fonts"
BODY_SOURCE = CACHE_DIR / "vivoSans-Regular.ttf"
BODY_URL = "https://developersstatic.vivo.com/developers/1cdcaef3b39848f290bf90346642ed1d/20241022/vivo%20Sans.zip"
BODY_SHA256 = "e18a429e049616b6fb53f5ad3117afd21d17bb84612bd7812a8a5a2af0c8b725"
BODY_LICENSE = PROJECT_ROOT / "docs" / "licenses" / "vivo-sans.txt"
EXTRA_CHARS_FILE = PROJECT_ROOT / "scripts" / "hanalei-extra-chars.txt"
MAX_PRODUCTION_SIZE = 500 * 1024
TARGET_CLASSES = {"font-hanalei", "hanalei-enabled"}
VOID_TAGS = {
    "area", "base", "br", "col", "embed", "hr", "img", "input",
    "link", "meta", "param", "source", "track", "wbr",
}
TEXT_EXTENSIONS = {
    ".astro", ".css", ".html", ".js", ".json", ".jsx", ".md", ".mdx",
    ".mjs", ".styl", ".svelte", ".ts", ".tsx", ".txt", ".vue", ".yaml", ".yml",
}

class HanaleiTextParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.capture_depth = 0
        self.characters: set[str] = set()

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        # Animated text is stored in attributes, not server-rendered text nodes.
        classes = dict(attrs).get("class") or ""
        if self.capture_depth or TARGET_CLASSES.intersection(classes.split()):
            text = dict(attrs).get("data-text")
            if text:
                try:
                    values = json.loads(text)
                    if isinstance(values, str):
                        self.characters.update(normalized_characters(values))
                    elif isinstance(values, list):
                        for value in values:
                            if isinstance(value, str): self.characters.update(normalized_characters(value))
                except (ValueError, TypeError):
                    self.characters.update(normalized_characters(text))
        if self.capture_depth:
            if tag not in VOID_TAGS:
                self.capture_depth += 1
            return
        classes = next((value for name, value in attrs if name == "class" and value), "")
        if tag not in VOID_TAGS and TARGET_CLASSES.intersection(classes.split()):
            self.capture_depth = 1

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        return

    def handle_endtag(self, tag: str) -> None:
        if self.capture_depth:
            self.capture_depth -= 1

    def handle_data(self, data: str) -> None:
        if self.capture_depth:
            self.characters.update(normalized_characters(data))

def normalized_characters(text: str) -> set[str]:
    # Compose marks in their actual context, never across unordered set entries.
    chars = set(text) | set(unicodedata.normalize("NFC", text))
    return {c for c in chars if c.isprintable() or unicodedata.category(c) == "Zs"}

def base_characters() -> set[str]:
    characters = {chr(codepoint) for codepoint in range(0x20, 0x100)}
    characters.update(chr(codepoint) for codepoint in range(0x3000, 0x3040))
    return normalized_characters("".join(sorted(characters)))

def read_extra_characters() -> set[str]:
    if not EXTRA_CHARS_FILE.is_file():
        return set()
    lines = EXTRA_CHARS_FILE.read_text(encoding="utf-8").splitlines()
    content = "\n".join(line for line in lines if not line.lstrip().startswith("#"))
    return normalized_characters(content)

def collect_rendered_characters() -> tuple[set[str], int]:
    html_files = sorted((PROJECT_ROOT / "dist").rglob("*.html"))
    if not html_files:
        raise SystemExit("No production HTML found in dist. Run astro build first.")
    characters = base_characters()
    characters.update(read_extra_characters())
    for path in html_files:
        parser = HanaleiTextParser()
        parser.feed(path.read_text(encoding="utf-8", errors="ignore"))
        characters.update(parser.characters)
    return characters, len(html_files)

def collect_source_characters() -> tuple[set[str], int]:
    source_files = sorted(
        path for path in (PROJECT_ROOT / "src").rglob("*")
        if path.is_file() and path.suffix.lower() in TEXT_EXTENSIONS
    )
    characters = base_characters()
    characters.update(read_extra_characters())
    for path in source_files:
        characters.update(normalized_characters(path.read_text(encoding="utf-8", errors="ignore")))
    return characters, len(source_files)

class ArticleTextParser(HTMLParser):
    """Only the visible Markdown subtree. Comment JSON and widget text aren't prose."""

    SKIP_TAGS = {
        "script", "style", "noscript", "template", "pre", "code", "kbd", "samp",
        "svg", "math", "button", "h1", "h2", "h3", "h4", "h5", "h6",
        "strong", "b", "a", "em", "i",
    }
    SKIP_CLASSES = {
        "expressive-code", "katex", "mermaid-diagram", "no-styling", "article-poll",
        "article-post-card", "article-chat", "article-audio", "article-figure", "article-table-card",
        "article-serif", "article-serif-center", "article-serif-right",
    }

    def __init__(self) -> None:
        super().__init__()
        self.stack = [(False, False)]
        self.characters = set()

    def handle_starttag(self, tag, attrs):
        if tag in VOID_TAGS:
            return
        attributes = dict(attrs)
        classes = (attributes.get("class") or "").split()
        in_body, prose = self.stack[-1]
        if "markdown-content" in classes and "custom-md" in classes:
            in_body = True
        if tag in self.SKIP_TAGS or self.SKIP_CLASSES.intersection(classes) or "data-footnotes" in attributes:
            in_body = False
        self.stack.append((in_body, in_body and (prose or tag in {"p", "li", "dd", "td"})))

    def handle_endtag(self, tag):
        if len(self.stack) > 1 and tag not in VOID_TAGS:
            self.stack.pop()

    def handle_data(self, data):
        if self.stack[-1][1]:
            self.characters.update(normalized_characters(data))


def article_characters(root: Path, dev: bool) -> tuple[set[str], int]:
    characters = base_characters()
    count = 0
    if dev:
        # Only used by the local dev server. Production always reads final HTML.
        for path in (root / "src/content/posts").rglob("*.md*"):
            if path.suffix.lower() not in {".md", ".mdx"}:
                continue
            text = path.read_text(encoding="utf-8-sig")
            parts = re.split(r"^---[ \t]*$", text, maxsplit=2, flags=re.MULTILINE)
            if len(parts) == 3 and not parts[0].strip():
                if re.search(r"^encrypted:\s*true\b", parts[1], re.MULTILINE):
                    continue
                text = parts[2]
            characters.update(normalized_characters(text))
            count += 1
    else:
        for path in (root / "dist/posts").rglob("*.html"):
            parser = ArticleTextParser()
            parser.feed(path.read_text(encoding="utf-8"))
            parser.close()
            if parser.characters:
                characters.update(parser.characters)
                count += 1
    if not count:
        raise SystemExit("No Markdown article bodies found for the reading font.")
    return characters, count


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def prepare_body_source() -> None:
    """Keep the full font out of public/, dist/ and Git, including on fresh clones."""
    if not BODY_SOURCE.exists():
        print("[font:subset] Downloading the official vivo Sans archive once...", flush=True)
        try:
            with tempfile.TemporaryDirectory(dir=CACHE_DIR) as folder:
                archive = Path(folder) / "fonts.zip"
                with urllib.request.urlopen(BODY_URL, timeout=90) as response, archive.open("wb") as dest:
                    shutil.copyfileobj(response, dest)
                with zipfile.ZipFile(archive) as bundle:
                    member, = [item for item in bundle.infolist()
                               if item.filename.endswith("/" + BODY_SOURCE.name)
                               and not item.filename.startswith("__MACOSX/")]
                    if member.file_size != 7786748:
                        raise ValueError("Unexpected font size")
                    candidate = Path(folder) / BODY_SOURCE.name
                    candidate.write_bytes(bundle.read(member))
                    if sha256(candidate) != BODY_SHA256:
                        raise ValueError("Unexpected font checksum")
                    os.replace(candidate, BODY_SOURCE)
        except (OSError, ValueError, zipfile.BadZipFile) as error:
            raise SystemExit(f"Could not prepare vivo Sans: {error}. Place the official font at {BODY_SOURCE}.")
    if sha256(BODY_SOURCE) != BODY_SHA256:
        raise SystemExit(f"Unexpected vivo Sans file at {BODY_SOURCE}. Check the pinned official version.")


def save_subset(source: Path, characters: set[str], output: Path, license_text: str) -> int:
    options = subset.Options()
    options.flavor = "woff2"
    options.layout_features = ["*"]
    options.name_IDs = ["*"]
    options.name_legacy = True
    options.name_languages = ["*"]
    options.recalc_average_width = True
    font = subset.load_font(str(source), options)
    font.recalcTimestamp = False
    supported = set(font.getBestCmap() or {})
    included = sorted({ord(character) for character in characters} & supported)
    if not included:
        raise SystemExit(f"The {source.name} subset character set is empty.")
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(unicodes=included)
    subsetter.subset(font)
    if license_text:
        # Retain the original notices and include the full agreement in the web font.
        names = font["name"]
        for language in (0x409, 0x804):
            original = names.getName(13, 3, 1, language)
            notice = original.toUnicode() + "\n" if original else ""
            names.setName(notice + license_text, 13, 3, 1, language)
    subset.save_font(font, str(output), options)
    return len(included)


def build_subset(source: Path, target: str, scan: tuple[set[str], int], dev: bool,
                 license_text: str = "") -> None:
    characters, scanned = scan
    mode = "dev" if dev else "production"
    output_dir = PUBLIC_FONTS if dev else PROJECT_ROOT / "dist/assets/font"
    output_dir.mkdir(parents=True, exist_ok=True)
    cache = CACHE_DIR / f"{mode}-{target}"
    metadata = cache.with_suffix(".json")
    inputs = (sha256(source), sha256(Path(__file__)), fontTools.__version__,
              license_text, "".join(sorted(characters)))
    fingerprint = hashlib.sha256("\n".join(inputs).encode("utf-8")).hexdigest()
    try:
        info = json.loads(metadata.read_text(encoding="utf-8"))
        cached = info["key"] == fingerprint and info["sha256"] == sha256(cache)
        glyphs = int(info["glyphs"])
    except (OSError, ValueError, TypeError, KeyError):
        cached = False
    if not cached:
        with tempfile.TemporaryDirectory(dir=CACHE_DIR) as folder:
            temp = Path(folder) / target
            glyphs = save_subset(source, characters, temp, license_text)
            info = {"key": fingerprint, "glyphs": glyphs, "sha256": sha256(temp)}
            temp_meta = temp.with_suffix(".json")
            temp_meta.write_text(json.dumps(info), encoding="utf-8")
            os.replace(temp, cache)
            os.replace(temp_meta, metadata)
    size = cache.stat().st_size
    if not dev and size > MAX_PRODUCTION_SIZE:
        raise SystemExit(f"Production {target} is too large: {size / 1024:.1f} KiB")
    output = output_dir / target
    if not output.exists() or sha256(output) != info["sha256"]:
        temporary = CACHE_DIR / f"{os.getpid()}-{target}"
        try:
            shutil.copyfile(cache, temporary)
            os.replace(temporary, output)
        finally:
            temporary.unlink(missing_ok=True)
    print(f"[font:subset] {mode} {target}: scanned {scanned} files, "
          f"{glyphs} characters, {'reused' if cached else 'wrote'} {size / 1024:.1f} KiB")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-only", action="store_true", help="generate dev fonts from source")
    dev = parser.parse_args().source_only
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    prepare_body_source()
    build_subset(BODY_SOURCE, "vivo-sans-body.woff2", article_characters(PROJECT_ROOT, dev),
                 dev, BODY_LICENSE.read_text(encoding="utf-8"))
    build_subset(PUBLIC_FONTS / "Hanalei.woff2", "Hanalei-subset.woff2",
                 collect_source_characters() if dev else collect_rendered_characters(), dev)
    if not dev:
        # Astro copies public/ before running this step, including legacy dev files.
        for name in ("Hanalei.woff2", "Hanalei-subset.woff2.cache.json"):
            (PROJECT_ROOT / "dist/assets/font" / name).unlink(missing_ok=True)


if __name__ == "__main__":
    main()
