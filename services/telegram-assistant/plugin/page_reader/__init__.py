"""Hermes plugin: gives web_extract a reader that runs on this server.

Without it web_extract always fails here, because Hermes' own readers all need a paid key.
"""

from __future__ import annotations

from typing import Any
from urllib.parse import urljoin

import requests
from agent.web_search_provider import WebSearchProvider

_MAX_BYTES = 20_000_000
_MAX_REDIRECTS = 6
_HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; personal-assistant/1.0)",
    "Accept-Language": "de,bg;q=0.8,en;q=0.6",
}


def _fetch(url: str) -> tuple[str, str, bytes]:
    """Follows redirects by hand, so each new address is checked too and none leads into this server."""
    from tools.url_safety import is_safe_url

    for _ in range(_MAX_REDIRECTS):
        if not is_safe_url(url):
            raise ValueError("This address is private and is not opened.")
        with requests.get(url, headers=_HEADERS, timeout=(10, 30), allow_redirects=False, stream=True) as answer:
            if answer.is_redirect:
                url = urljoin(url, answer.headers["location"])
                continue
            answer.raise_for_status()
            body = b""
            for part in answer.iter_content(65536):
                body += part
                if len(body) > _MAX_BYTES:
                    raise ValueError("The file is larger than 20 MB.")
            return url, answer.headers.get("content-type", "").lower(), body
    raise ValueError("Too many redirects.")


def _read_pdf(body: bytes) -> tuple[str, str]:
    import pymupdf

    with pymupdf.open(stream=body, filetype="pdf") as doc:
        return (doc.metadata or {}).get("title") or "", "\n\n".join(page.get_text() for page in doc)


def _read_html(url: str, body: bytes) -> tuple[str, str]:
    import trafilatura

    text = trafilatura.extract(
        body, url=url, output_format="markdown", include_links=True, include_tables=True, favor_recall=True
    )
    meta = trafilatura.extract_metadata(body)
    return (meta.title if meta else "") or "", text or ""


def read_page(url: str) -> dict[str, Any]:
    result: dict[str, Any] = {"url": url, "title": "", "content": "", "raw_content": ""}
    try:
        final, kind, body = _fetch(url)
        if "pdf" in kind or body.startswith(b"%PDF"):
            title, text = _read_pdf(body)
        elif "html" in kind or not kind:
            title, text = _read_html(final, body)
        elif kind.startswith("text/") or "json" in kind or "xml" in kind:
            title, text = "", body.decode("utf-8", "replace")
        else:
            raise ValueError(f"Not a readable page: {kind}")
        if not text.strip():
            raise ValueError("No text found in it. Open it with browser_navigate instead.")
        result.update(url=final, title=title, content=text, raw_content=text, metadata={"sourceURL": final})
    except (requests.RequestException, ValueError, RuntimeError) as error:
        result["error"] = f"{type(error).__name__}: {error}. If it is a normal page, try browser_navigate."
    return result


class PageReader(WebSearchProvider):
    @property
    def name(self) -> str:
        return "page_reader"

    def is_available(self) -> bool:
        return True

    def supports_search(self) -> bool:
        return False

    def supports_extract(self) -> bool:
        return True

    def extract(self, urls: list[str], **_: Any) -> list[dict[str, Any]]:
        return [read_page(url) for url in urls]


def register(ctx: Any) -> None:
    ctx.register_web_search_provider(PageReader())
