#!/usr/bin/env python3
"""Convert the project's Markdown docs (with their images) to PDF.

    python3 tools/make-pdf.py              converts plan.md and game-mechanics.md
    python3 tools/make-pdf.py some/file.md converts the given file(s)

PDFs are written to docs/pdf/. Needs Google Chrome (or Chromium) and markdown-it-py.
"""
import html
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

try:
    from markdown_it import MarkdownIt
except ImportError:
    sys.exit("Missing library. Run: pip install markdown-it-py")

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "pdf"
DEFAULT_DOCS = [ROOT / "plan.md", ROOT / "game-mechanics.md"]
BROWSERS = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]

CSS = """
@page { size: A4; margin: 16mm 15mm; }
body { font: 10.5pt/1.45 'Liberation Sans', Arial, sans-serif; color: #1c1c1c; margin: 0; }
h1 { font-size: 21pt; margin: 0 0 8pt; }
h2 { font-size: 15pt; margin: 18pt 0 6pt; border-bottom: 1px solid #ccc; padding-bottom: 3pt; }
h3 { font-size: 12pt; margin: 14pt 0 4pt; }
h1, h2, h3 { break-after: avoid; }
table { border-collapse: collapse; width: 100%; margin: 8pt 0; font-size: 9pt; }
th, td { border: 1px solid #c4c4c4; padding: 4pt 6pt; text-align: left; vertical-align: top; }
th { background: #eee; }
tr, pre { break-inside: avoid; }
code { font-family: 'DejaVu Sans Mono', monospace; font-size: 88%; background: #f1f1f1; overflow-wrap: anywhere; }
pre { background: #f1f1f1; padding: 8pt; white-space: pre-wrap; }
p:has(img) { break-inside: avoid; }
p:not(:has(img)):has(+ p > img) { break-after: avoid; }
img { display: block; max-width: 100%; max-height: 215mm; margin: 5pt auto; }
"""


def convert(source: Path, browser: str) -> Path:
    body = MarkdownIt("commonmark").enable("table").render(source.read_text(encoding="utf-8"))
    base = source.parent.as_uri() + "/"  # lets relative image links resolve
    page = (
        f'<!doctype html><html lang="en"><head><meta charset="utf-8"><base href="{html.escape(base)}">'
        f"<title>{html.escape(source.stem)}</title><style>{CSS}</style></head><body>{body}</body></html>"
    )
    target = OUT / f"{source.stem}.pdf"
    with tempfile.TemporaryDirectory() as tmp:
        page_file, pdf_file = Path(tmp, "page.html"), Path(tmp, "page.pdf")
        page_file.write_text(page, encoding="utf-8")
        result = subprocess.run(
            [browser, "--headless", "--disable-gpu", f"--user-data-dir={tmp}/profile",
             "--no-first-run", "--no-pdf-header-footer", f"--print-to-pdf={pdf_file}", page_file.as_uri()],
            capture_output=True, text=True, timeout=120,
        )
        if not pdf_file.exists():
            sys.exit(f"Chrome could not create {target.name}:\n{result.stderr[-1500:]}")
        shutil.copyfile(pdf_file, target)
    return target


def main() -> None:
    docs = [Path(arg).resolve() for arg in sys.argv[1:]] or DEFAULT_DOCS
    missing = [str(doc) for doc in docs if not doc.is_file()]
    if missing:
        sys.exit("File not found: " + ", ".join(missing))
    browser = next((path for name in BROWSERS if (path := shutil.which(name))), None)
    if not browser:
        sys.exit("Google Chrome or Chromium is needed but was not found.")
    OUT.mkdir(parents=True, exist_ok=True)
    for doc in docs:
        print("Created", convert(doc, browser))


if __name__ == "__main__":
    main()
