"""
Build the puzzle images from images/manifest.json (spec §8.4).

  python3 scripts/images/build_images.py            # all images
  python3 scripts/images/build_images.py lynx koala # just these ids

For each entry: check the licence is allowed, download the picture (from
Wikimedia Commons at the size needed, or the given URL), crop to 3:2 (centre,
or the entry's "crop" box as fractions x, y, w, h), and write
  public/images/puzzle/<id>-<hash>.webp   2400 x 1600
  public/images/thumb/<id>-<hash>.webp    480 x 320
then src/images/catalogue.json, which the app imports. The hash in the file
name changes when the picture changes, so the files can be cached for a year.
Downloads are cached in images/.cache/ (not committed).
"""
import hashlib
import io
import json
import math
import os
import sys

from PIL import Image, ImageOps

from common import get, licence_ok

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
MANIFEST = os.path.join(ROOT, "images", "manifest.json")
CACHE = os.path.join(ROOT, "images", ".cache")
OUT = os.path.join(ROOT, "public", "images")
CATALOGUE = os.path.join(ROOT, "src", "images", "catalogue.json")
W, H = 2400, 1600
TW, TH = 480, 320
CATEGORIES = ["landscapes", "nature", "animals", "cityscapes", "art", "space"]

Image.MAX_IMAGE_PIXELS = 400_000_000  # some museum scans are very large


def download(e: dict) -> bytes:
    path = os.path.join(CACHE, e["id"])
    if os.path.exists(path):
        return open(path, "rb").read()
    if e["source"] == "commons":
        info = get("https://commons.wikimedia.org/w/api.php", {
            "action": "query", "format": "json", "titles": "File:" + e["file"],
            "prop": "imageinfo", "iiprop": "url|size",
        }, gap=1.5)
        ii = list(info["query"]["pages"].values())[0]["imageinfo"][0]
        # Ask for just enough pixels for the crop (plus a margin), not the full original.
        need = max(W, math.ceil(H * ii["width"] / ii["height"])) + 200
        if need < ii["width"]:
            info = get("https://commons.wikimedia.org/w/api.php", {
                "action": "query", "format": "json", "titles": "File:" + e["file"],
                "prop": "imageinfo", "iiprop": "url", "iiurlwidth": need,
            }, gap=1.5)
            url = list(info["query"]["pages"].values())[0]["imageinfo"][0]["thumburl"]
        else:
            url = ii["url"]
    else:
        url = e["url"]
    data = get(url, raw=True, gap=1.5)
    os.makedirs(CACHE, exist_ok=True)
    open(path, "wb").write(data)
    return data


def crop_box(w: int, h: int, crop: dict | None):
    if crop:
        return tuple(round(v) for v in (crop["x"] * w, crop["y"] * h, (crop["x"] + crop["w"]) * w, (crop["y"] + crop["h"]) * h))
    cw, ch = (h * 1.5, h) if w / h >= 1.5 else (w, w / 1.5)
    return tuple(round(v) for v in ((w - cw) / 2, (h - ch) / 2, (w + cw) / 2, (h + ch) / 2))


def build(e: dict) -> dict:
    if not licence_ok(e["licence"]):
        raise SystemExit(f"{e['id']}: licence {e['licence']!r} is not on the allowed list")
    if e["category"] not in CATEGORIES:
        raise SystemExit(f"{e['id']}: unknown category {e['category']!r}")
    img = ImageOps.exif_transpose(Image.open(io.BytesIO(download(e)))).convert("RGB")
    box = crop_box(*img.size, e.get("crop"))
    cw, ch = box[2] - box[0], box[3] - box[1]
    if cw < W or ch < H:
        raise SystemExit(f"{e['id']}: crop is only {cw} x {ch}, need {W} x {H}")
    if abs(cw / ch - 1.5) > 0.01:
        raise SystemExit(f"{e['id']}: crop is not 3:2 ({cw} x {ch})")
    pic = img.crop(box).resize((W, H), Image.LANCZOS)
    big = b""
    for q in (82, 74, 66):  # very detailed pictures get a little more compression
        buf = io.BytesIO()
        pic.save(buf, "WEBP", quality=q, method=6)
        big = buf.getvalue()
        if len(big) <= 1_000_000:
            break
    tag = hashlib.sha256(big).hexdigest()[:8]
    tb = io.BytesIO()
    pic.resize((TW, TH), Image.LANCZOS).save(tb, "WEBP", quality=80, method=6)
    for sub, data in (("puzzle", big), ("thumb", tb.getvalue())):
        d = os.path.join(OUT, sub)
        os.makedirs(d, exist_ok=True)
        for old in os.listdir(d):  # drop older versions of this picture
            if old.startswith(e["id"] + "-") and old != f"{e['id']}-{tag}.webp":
                os.remove(os.path.join(d, old))
        open(os.path.join(d, f"{e['id']}-{tag}.webp"), "wb").write(data)
    print(f"{e['id']:28} {len(big) // 1024:5} KB")
    return {
        "id": e["id"], "title": e["title"], "category": e["category"], "width": W, "height": H,
        "src": f"/images/puzzle/{e['id']}-{tag}.webp", "thumb": f"/images/thumb/{e['id']}-{tag}.webp",
        "creator": e["creator"], "licence": e["licence"], "licenceUrl": e["licenceUrl"],
        "sourcePage": e["sourcePage"],
    }


def main():
    manifest = json.load(open(MANIFEST))
    ids = [e["id"] for e in manifest]
    if len(ids) != len(set(ids)):
        raise SystemExit("duplicate ids in the manifest")
    only = set(sys.argv[1:])
    old = {c["id"]: c for c in json.load(open(CATALOGUE))} if os.path.exists(CATALOGUE) else {}
    cat = []
    for e in manifest:
        cat.append(build(e) if not only or e["id"] in only else old.get(e["id"]) or build(e))
    os.makedirs(os.path.dirname(CATALOGUE), exist_ok=True)
    json.dump(cat, open(CATALOGUE, "w"), indent=1, ensure_ascii=False)
    print(f"{len(cat)} images in {os.path.relpath(CATALOGUE, ROOT)}")


if __name__ == "__main__":
    main()
