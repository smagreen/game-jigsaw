"""
Find candidate puzzle images and make a numbered contact sheet to choose from.

  python3 scripts/images/find_candidates.py commons <Category_name> <out_dir> [max]
  python3 scripts/images/find_candidates.py tree <Category_name> <out_dir> [max]   (walks sub-categories)
  python3 scripts/images/find_candidates.py search "<Commons search>" <out_dir> [max]
  python3 scripts/images/find_candidates.py nasa <search words> <out_dir> [max]

Only images with an allowed licence (common.ALLOWED) and big enough for a
2400 x 1600 crop are kept. Writes candidates.json and sheet.png to out_dir.
"""
import html
import io
import json
import os
import re
import sys

from PIL import Image, ImageDraw

from common import get, licence_ok

MIN_W, MIN_H = 2400, 1600
COMMONS = "https://commons.wikimedia.org/w/api.php"


def strip_html(s: str) -> str:
    return html.unescape(re.sub(r"<[^>]+>", "", s or "")).strip()


def landscape_ok(w: int, h: int) -> bool:
    # Must fit a 3:2 crop of at least 2400 x 1600 without throwing most of it away.
    if w < h:
        return False
    cw, ch = (h * 1.5, h) if w / h >= 1.5 else (w, w / 1.5)
    return cw >= MIN_W and ch >= MIN_H and 1.2 <= w / h <= 2.3


def commons(category: str, limit: int):
    return _commons_query({
        "generator": "categorymembers", "gcmtitle": "Category:" + category, "gcmtype": "file",
        "gcmlimit": 50, "gcmsort": "timestamp", "gcmdir": "desc",
    }, limit)


def search(q: str, limit: int):
    """Commons full-text search over files, e.g. 'haswbstatement:P275=Q6938433 kingfisher'."""
    return _commons_query({
        "generator": "search", "gsrsearch": q + " filetype:bitmap", "gsrnamespace": 6, "gsrlimit": 50,
    }, limit)


def _commons_query(gen: dict, limit: int, once: bool = False):
    out, cont = [], {}
    while len(out) < limit:
        d = get(COMMONS, {
            "action": "query", "format": "json", **gen,
            "prop": "imageinfo", "iiprop": "url|size|extmetadata|mime", "iiurlwidth": 480, **cont,
        }, gap=1.5)
        for p in (d.get("query", {}).get("pages", {}) or {}).values():
            ii = (p.get("imageinfo") or [{}])[0]
            if ii.get("mime") not in ("image/jpeg", "image/png", "image/tiff"):
                continue
            m = ii.get("extmetadata", {})
            lic = m.get("LicenseShortName", {}).get("value", "")
            if not licence_ok(lic) or not landscape_ok(ii.get("width", 0), ii.get("height", 0)):
                continue
            out.append({
                "source": "commons", "title": p["title"].removeprefix("File:"),
                "page": ii.get("descriptionurl"), "url": ii.get("url"), "thumb": ii.get("thumburl"),
                "width": ii["width"], "height": ii["height"], "licence": lic,
                "licenceUrl": m.get("LicenseUrl", {}).get("value", ""),
                "creator": strip_html(m.get("Artist", {}).get("value", "")),
                "description": strip_html(m.get("ImageDescription", {}).get("value", ""))[:200],
            })
        if once or "continue" not in d:
            break
        cont = d["continue"]
    return out[:limit]


def tree(category: str, limit: int, depth: int = 3):
    """Like commons(), but also walks sub-categories (animal categories nest deeply)."""
    titles, seen, todo = [], set(), [(category, 0)]
    while todo and len(titles) < limit * 8:
        cat, lvl = todo.pop(0)
        if cat in seen:
            continue
        seen.add(cat)
        cont = {}
        while True:
            d = get(COMMONS, {
                "action": "query", "format": "json", "list": "categorymembers",
                "cmtitle": "Category:" + cat, "cmtype": "file|subcat", "cmlimit": 200, **cont,
            }, gap=1.5)
            for m in d.get("query", {}).get("categorymembers", []):
                if m["ns"] == 14 and lvl < depth:
                    todo.append((m["title"].removeprefix("Category:"), lvl + 1))
                elif m["ns"] == 6:
                    titles.append(m["title"])
            if "continue" not in d:
                break
            cont = d["continue"]
    out = []
    for i in range(0, len(titles), 50):
        out += _commons_query({"titles": "|".join(titles[i:i + 50])}, limit - len(out), once=True)
        if len(out) >= limit:
            break
    return out[:limit]


def nasa(q: str, limit: int):
    d = get("https://images-api.nasa.gov/search", {"q": q, "media_type": "image", "page_size": 100})
    out = []
    for it in d["collection"]["items"]:
        data = it["data"][0]
        links = it.get("links") or []
        thumb = next((l["href"] for l in links if l.get("rel") == "preview"), None)
        if not thumb:
            continue
        nid = data["nasa_id"]
        out.append({
            "source": "nasa", "title": data.get("title", ""), "nasaId": nid,
            "page": f"https://images.nasa.gov/details/{nid}", "url": None, "thumb": thumb,
            "width": 0, "height": 0, "licence": "NASA (public domain)",
            "licenceUrl": "https://www.nasa.gov/nasa-brand-center/images-and-media/",
            "creator": data.get("photographer") or data.get("secondary_creator") or data.get("center", "NASA"),
            "description": strip_html(data.get("description", ""))[:200],
        })
        if len(out) >= limit * 2:
            break
    # Size check needs the original: look it up and keep only big enough ones.
    keep = []
    for c in out:
        assets = get(f"https://images-api.nasa.gov/asset/{c['nasaId']}", gap=0.3)
        hrefs = [i["href"] for i in assets["collection"]["items"]]
        orig = next((h for h in hrefs if "~orig." in h and h.lower().endswith((".jpg", ".jpeg", ".png", ".tif"))), None)
        if not orig:
            continue
        c["url"] = orig.replace("http://", "https://")
        keep.append(c)
    return keep


def sheet(cands, out_dir):
    if not cands:
        return
    tw, th, cols = 360, 240, 5
    rows = (len(cands) + cols - 1) // cols
    img = Image.new("RGB", (cols * tw, rows * (th + 22)), "white")
    draw = ImageDraw.Draw(img)
    for i, c in enumerate(cands):
        try:
            t = Image.open(io.BytesIO(get(c["thumb"], raw=True, gap=1.5))).convert("RGB")
        except Exception as e:  # keep going; mark the gap
            print("thumb failed", c["title"], e)
            continue
        if not c["width"]:
            c["thumbSize"] = t.size
        # Centre 3:2 crop, as the puzzle would use by default.
        w, h = t.size
        cw, ch = (h * 1.5, h) if w / h >= 1.5 else (w, w / 1.5)
        box = ((w - cw) / 2, (h - ch) / 2, (w + cw) / 2, (h + ch) / 2)
        t = t.crop(tuple(int(v) for v in box)).resize((tw - 6, th - 4))
        x, y = (i % cols) * tw, (i // cols) * (th + 22)
        img.paste(t, (x + 3, y + 2))
        draw.text((x + 6, y + th + 4), f"{i}: {c['title'][:44]}", fill="black")
    img.save(os.path.join(out_dir, "sheet.png"))


def main():
    kind, query, out_dir = sys.argv[1], sys.argv[2], sys.argv[3]
    limit = int(sys.argv[4]) if len(sys.argv) > 4 else 30
    os.makedirs(out_dir, exist_ok=True)
    cands = {"commons": commons, "tree": tree, "search": search, "nasa": nasa}[kind](query, limit)
    json.dump(cands, open(os.path.join(out_dir, "candidates.json"), "w"), indent=1)
    print(f"{len(cands)} candidates")
    sheet(cands, out_dir)


if __name__ == "__main__":
    main()
