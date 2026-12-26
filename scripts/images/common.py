"""Shared bits for the image scripts: polite HTTP, the licence allow-list."""
import json
import time
import urllib.error
import urllib.parse
import urllib.request

UA = "jigsaw-image-pipeline/0.1 (personal, non-commercial puzzle game)"
_last = 0.0


def get(url: str, params: dict | None = None, raw: bool = False, gap: float = 1.0):
    """GET with a fixed User-Agent and at least `gap` seconds between requests."""
    global _last
    if params:
        url += ("&" if "?" in url else "?") + urllib.parse.urlencode(params)
    wait = _last + gap - time.time()
    if wait > 0:
        time.sleep(wait)
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=60) as r:
                body = r.read()
            _last = time.time()
            return body if raw else json.loads(body)
        except urllib.error.HTTPError as e:
            _last = time.time()
            if e.code not in (429, 500, 502, 503, 504) or attempt == 3:
                raise
            # Rate limited or busy: wait as long as asked (or longer each time).
            time.sleep(max(int(e.headers.get("Retry-After") or 0), 20 * (attempt + 1)))
        except (urllib.error.URLError, TimeoutError):
            _last = time.time()
            if attempt == 3:
                raise
            time.sleep(5 * (attempt + 1))


# Spec §8.3. Short names as Wikimedia Commons reports them, plus our own tags.
ALLOWED = {
    "public domain", "pd", "cc0", "cc0 1.0",
    "cc by 1.0", "cc by 2.0", "cc by 2.5", "cc by 3.0", "cc by 4.0",
    "nasa (public domain)",
}


def licence_ok(name: str) -> bool:
    n = (name or "").strip().lower()
    if "sa" in n.replace("-", " ").split() or "nc" in n.replace("-", " ").split() or "nd" in n.replace("-", " ").split():
        return False
    return n in ALLOWED
