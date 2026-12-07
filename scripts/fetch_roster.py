#!/usr/bin/env python3
"""
Blue Archive Guess Who — Roster & Asset Collector
Fetches playable students from SchaleDB (EN + JP fallback) and female NPCs
from Blue Archive Wiki (Category:NPC), optimizes all standing sprites to WebP,
computes horizontal focal points and aspect ratios, downloads/generates white
school logos, and writes data/roster.json.
"""

from __future__ import annotations

import concurrent.futures
import json
import os
import re
import sys
import time
import unicodedata
from io import BytesIO
from pathlib import Path
from typing import Any

import requests
from PIL import Image

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
SPRITES_DIR = ROOT_DIR / "public" / "assets" / "sprites"
LOGOS_DIR = ROOT_DIR / "public" / "assets" / "logos"
ROSTER_PATH = DATA_DIR / "roster.json"

SCHALEDB_EN_URL = "https://schaledb.com/data/en/students.min.json"
SCHALEDB_JP_URL = "https://schaledb.com/data/jp/students.min.json"
SCHALEDB_PORTRAIT_URL = "https://schaledb.com/images/student/portrait/{id}.webp"
SCHALEDB_LOGO_URL = "https://schaledb.com/images/schoolicon/{school}.png"
WIKI_API_URL = "https://bluearchive.wiki/w/api.php"

USER_AGENT = "BAGuessWhoOnline/1.0 (local roster asset collector)"

MAX_SPRITE_HEIGHT = 650
ALPHA_THRESHOLD = 15
WEBP_QUALITY = 82
MIN_NPC_SPRITE_HEIGHT = 600

# Canonical school ordering: main academies -> minor academies -> collabs -> NPC
SCHOOL_ORDER = [
    # Main academies
    "Abydos",
    "Gehenna",
    "Trinity",
    "Millennium",
    "Hyakkiyako",
    "Shanhaijing",
    "RedWinter",
    "Valkyrie",
    "Arius",
    "SRT",
    # Minor academies
    "Highlander",
    "WildHunt",
    "Odyssey",
    "Kronos",
    # Collaborations
    "Tokiwadai",
    "Sakugawa",
    "ETC",
    # Unaffiliated / Organizations / NPCs
    "NPC",
]

SCHOOL_DISPLAY_NAMES = {
    "Abydos": "Abydos",
    "Gehenna": "Gehenna",
    "Trinity": "Trinity",
    "Millennium": "Millennium",
    "Hyakkiyako": "Hyakkiyako",
    "Shanhaijing": "Shanhaijing",
    "RedWinter": "Red Winter",
    "Valkyrie": "Valkyrie",
    "Arius": "Arius",
    "SRT": "SRT",
    "Highlander": "Highlander",
    "WildHunt": "Wildhunt",
    "Odyssey": "Odyssey",
    "Kronos": "Kronos",
    "Tokiwadai": "Tokiwadai",
    "Sakugawa": "Sakugawa",
    "ETC": "Collaboration",
    "NPC": "NPC",
}

# Known academy mapping from Blue Archive Wiki values -> canonical school keys
WIKI_SCHOOL_MAP = {
    "trinity": "Trinity",
    "trinity general school": "Trinity",
    "gehenna": "Gehenna",
    "gehenna academy": "Gehenna",
    "millennium": "Millennium",
    "millennium science school": "Millennium",
    "abydos": "Abydos",
    "abydos high school": "Abydos",
    "hyakkiyako": "Hyakkiyako",
    "hyakkiyako alliance academy": "Hyakkiyako",
    "shanhaijing": "Shanhaijing",
    "shanhaijing senior secondary school": "Shanhaijing",
    "red winter": "RedWinter",
    "redwinter": "RedWinter",
    "red winter federal academy": "RedWinter",
    "valkyrie": "Valkyrie",
    "valkyrie police academy": "Valkyrie",
    "arius": "Arius",
    "arius branch school": "Arius",
    "srt": "SRT",
    "srt special academy": "SRT",
    "highlander": "Highlander",
    "highlander railroad academy": "Highlander",
    "wildhunt": "WildHunt",
    "wild hunt": "WildHunt",
    "wildhunt academy of arts": "WildHunt",
    "odyssey": "Odyssey",
    "odyssey maritime school": "Odyssey",
    "kronos": "Kronos",
    "kronos school of journalism": "Kronos",
}

COLLAB_SCHOOLS = {"Tokiwadai", "Sakugawa", "ETC"}

# Explicit blocklist of male, androgynous/masculine, or non-female entities
MALE_OR_NON_FEMALE_NPCS = {
    "black suit": "PNJ masculin / entité Gematria",
    "maestro": "PNJ masculin / entité Gematria",
    "golconde": "PNJ masculin / entité Gematria",
    "golconde & decalcomanie": "PNJ masculin / entité Gematria",
    "decalcomanie": "PNJ masculin / entité Gematria",
    "francis": "PNJ masculin / entité Gematria",
    "underground dweller": "PNJ masculin / entité Gematria",
    "phrenapates": "PNJ masculin (Sensei alternatif)",
    "sensei": "PNJ masculin / protagoniste",
    "shiba seki master": "PNJ masculin (animal/adulte)",
    "kaiser pmc director": "PNJ masculin / robot Kaiser",
    "kaiser corporation president": "PNJ masculin / robot Kaiser",
    "kaiser general": "PNJ masculin / robot Kaiser",
}

# Known non-character vehicles / mobs / anonymous entities
VEHICLE_OR_MOB_KEYWORDS = [
    "ambulance",
    "truck",
    "crusaderchan",
    "inquisitor",
    "lunch duty",
    "terra machina",
    "tech-level",
    "the purge",
    "unknown student",
    "kaiser pmc",
    "automaton",
    "sweeper",
    "drone",
    "goliath",
    "tank",
    "helicopter",
]


def create_session() -> requests.Session:
    s = requests.Session()
    s.headers.update({"User-Agent": USER_AGENT})
    adapter = requests.adapters.HTTPAdapter(pool_connections=20, pool_maxsize=20, max_retries=3)
    s.mount("https://", adapter)
    s.mount("http://", adapter)
    return s


def slugify(text: str) -> str:
    norm = unicodedata.normalize("NFKD", text)
    ascii_str = "".join(ch for ch in norm if not unicodedata.combining(ch))
    slug = re.sub(r"[^a-zA-Z0-9]+", "_", ascii_str).strip("_").lower()
    return slug or "character"


def sort_key_name(text: str) -> str:
    norm = unicodedata.normalize("NFKD", text)
    return "".join(ch for ch in norm if not unicodedata.combining(ch)).casefold()


def strip_wiki_markup(val: str) -> str:
    if not val:
        return ""
    val = re.sub(r"<nowiki>.*?</nowiki>", "", val, flags=re.I | re.S)
    val = re.sub(r"<[^>]+>", "", val)
    val = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]+)\]\]", r"\1", val)
    val = re.sub(r"\{\{[^}]+\}\}", "", val)
    return val.strip()


def process_and_save_sprite(raw_bytes: bytes, dest_path: Path) -> tuple[int, int, float, float]:
    """
    Trims transparent borders (alpha > ALPHA_THRESHOLD), resizes to max height
    MAX_SPRITE_HEIGHT, computes focal_x on top 65% alpha mass, and writes WebP.
    Returns (width, height, aspect_ratio, focal_x).
    """
    im = Image.open(BytesIO(raw_bytes)).convert("RGBA")
    alpha = im.getchannel("A")
    mask = alpha.point(lambda a: 255 if a > ALPHA_THRESHOLD else 0)
    bbox = mask.getbbox()
    if bbox:
        im = im.crop(bbox)

    w, h = im.size
    if h > MAX_SPRITE_HEIGHT:
        scale = MAX_SPRITE_HEIGHT / h
        new_w = max(1, round(w * scale))
        im = im.resize((new_w, MAX_SPRITE_HEIGHT), Image.Resampling.LANCZOS)
        w, h = im.size

    # Compute horizontal center of mass across the top 65% of the sprite
    top_h = max(1, int(h * 0.65))
    top_alpha = im.crop((0, 0, w, top_h)).getchannel("A")
    alpha_bytes = top_alpha.tobytes()

    total_weight = 0
    weighted_x = 0
    # Sum alpha per column for speed and precision
    col_sums = [0] * w
    for y in range(top_h):
        row_offset = y * w
        row = alpha_bytes[row_offset : row_offset + w]
        for x, a in enumerate(row):
            if a > ALPHA_THRESHOLD:
                col_sums[x] += a

    for x, col_w in enumerate(col_sums):
        if col_w:
            total_weight += col_w
            weighted_x += x * col_w

    if total_weight > 0:
        focal_x = (weighted_x / total_weight + 0.5) / w
    else:
        focal_x = 0.5

    # Clamp gently so extreme outliers remain sensible
    focal_x = round(max(0.15, min(0.85, focal_x)), 4)
    aspect_ratio = round(w / h, 4) if h > 0 else 0.7

    dest_path.parent.mkdir(parents=True, exist_ok=True)
    im.save(dest_path, format="WEBP", quality=WEBP_QUALITY, method=6)
    return w, h, aspect_ratio, focal_x


def fetch_playable_students(session: requests.Session) -> tuple[list[dict[str, Any]], set[str]]:
    print("-> Téléchargement des données SchaleDB (EN + JP)...")
    r_en = session.get(SCHALEDB_EN_URL, timeout=30)
    r_en.raise_for_status()
    en_data = r_en.json()

    r_jp = session.get(SCHALEDB_JP_URL, timeout=30)
    r_jp.raise_for_status()
    jp_data = r_jp.json()

    # Merge EN with JP fallback for any IDs not yet present in EN
    merged: dict[str, dict[str, Any]] = {}
    for sid, entry in jp_data.items():
        merged[str(sid)] = entry
    for sid, entry in en_data.items():
        merged[str(sid)] = entry

    selected: list[dict[str, Any]] = []
    playable_names_lower: set[str] = set()

    for sid, s in sorted(merged.items(), key=lambda kv: int(kv[0])):
        raw_name = (s.get("Name") or "").strip()
        if not raw_name:
            continue
        # Exclude alt outfits in parentheses while keeping Shiroko*Terror
        if "(" in raw_name or ")" in raw_name:
            continue

        is_released = s.get("IsReleased") or [True, False, False]
        jp_released = bool(is_released[0]) if len(is_released) > 0 else True
        gl_released = bool(is_released[1]) if len(is_released) > 1 else False
        if not jp_released and not gl_released:
            continue

        school = (s.get("School") or "ETC").strip()
        if school not in SCHOOL_ORDER:
            school = WIKI_SCHOOL_MAP.get(school.lower(), school)

        family_name = (s.get("FamilyName") or "").strip()
        personal_name = (s.get("PersonalName") or "").strip()

        if raw_name == "Shiroko*Terror":
            display_name = "Shiroko Terror"
            short_name = "Shiroko Terror"
        elif family_name and personal_name:
            display_name = f"{family_name} {personal_name}"
            short_name = personal_name
        else:
            display_name = raw_name.replace("*", " ")
            short_name = display_name

        is_collab = school in COLLAB_SCHOOLS or "hatsune miku" in display_name.lower()
        source = "global" if gl_released else "jp"

        playable_names_lower.add(raw_name.lower())
        if personal_name:
            playable_names_lower.add(personal_name.lower())
        playable_names_lower.add(display_name.lower())

        selected.append(
            {
                "id": f"student_{sid}",
                "schaledb_id": int(sid),
                "name": display_name,
                "short_name": short_name,
                "family_name": family_name,
                "school": school,
                "affiliation": (s.get("Club") or "").strip(),
                "source": source,
                "is_npc": False,
                "is_collab": is_collab,
                "sprite_url": SCHALEDB_PORTRAIT_URL.format(id=sid),
                "slug": f"s_{sid}_{slugify(display_name)}",
            }
        )

    print(f"   {len(selected)} élèves jouables uniques retenues (EN+JP).")
    return selected, playable_names_lower


def fetch_wiki_npcs(
    session: requests.Session, playable_names_lower: set[str]
) -> tuple[list[dict[str, Any]], list[tuple[str, str]]]:
    print("-> Interrogation de Blue Archive Wiki (Category:NPC)...")
    titles: list[str] = []
    cmcontinue = None
    while True:
        params: dict[str, Any] = {
            "action": "query",
            "list": "categorymembers",
            "cmtitle": "Category:NPC",
            "cmlimit": "500",
            "format": "json",
        }
        if cmcontinue:
            params["cmcontinue"] = cmcontinue
        resp = session.get(WIKI_API_URL, params=params, timeout=30)
        resp.raise_for_status()
        data = resp.json()
        for m in data.get("query", {}).get("categorymembers", []):
            if m.get("ns") == 0:
                titles.append(m["title"])
        cmcontinue = data.get("continue", {}).get("cmcontinue")
        if not cmcontinue:
            break

    titles.sort()
    print(f"   {len(titles)} pages trouvées dans Category:NPC.")

    # Fetch wikitext & categories in batches
    pages_data: dict[str, dict[str, Any]] = {}
    for i in range(0, len(titles), 25):
        batch = titles[i : i + 25]
        resp = session.get(
            WIKI_API_URL,
            params={
                "action": "query",
                "titles": "|".join(batch),
                "prop": "revisions|categories",
                "rvprop": "content",
                "rvslots": "main",
                "cllimit": "500",
                "format": "json",
            },
            timeout=30,
        )
        resp.raise_for_status()
        for p in resp.json().get("query", {}).get("pages", {}).values():
            pages_data[p["title"]] = p

    candidates: list[dict[str, Any]] = []
    excluded: list[tuple[str, str]] = []

    for title in titles:
        p = pages_data.get(title, {})
        wt = (
            p.get("revisions", [{}])[0]
            .get("slots", {})
            .get("main", {})
            .get("*", "")
        )
        cats = {c["title"].replace("Category:", "") for c in p.get("categories", [])}
        tl = title.lower().strip()

        # 1. Unused / leak filter
        top_wt = wt[:600]
        is_unused_page = (
            bool(re.search(r"\{\{\s*Unused\s+(?:content|students)", top_wt, re.I))
            or "Pages containing unused contents" in cats
            or "(unused" in tl
            or "unused skin" in tl
            or tl.startswith("unknown student")
        )
        if is_unused_page:
            excluded.append((title, "Contenu inutilisé / leak"))
            continue

        # 2. Alt outfit of playable student
        if "(" in title and ")" in title:
            base = title.split("(")[0].strip().lower()
            if base in playable_names_lower or any(
                k in tl for k in ("casual", "nurse", "swimsuit", "dress", "bunny", "track", "new year", "maid")
            ):
                excluded.append((title, "Tenue alternative d'une élève déjà jouable"))
                continue

        if tl in playable_names_lower:
            excluded.append((title, "Déjà présente dans les élèves jouables"))
            continue

        # 3. Vehicles / mobs / anonymous enemies
        if any(kw in tl for kw in VEHICLE_OR_MOB_KEYWORDS):
            excluded.append((title, "Ennemi / véhicule / mob anonyme"))
            continue

        # 4. Male / non-female strict filter
        if tl in MALE_OR_NON_FEMALE_NPCS:
            excluded.append((title, MALE_OR_NON_FEMALE_NPCS[tl]))
            continue

        if "Members of Gematria" in cats and tl != "beatrice":
            excluded.append((title, "PNJ masculin / entité Gematria"))
            continue

        if "kaiser" in tl or "Members of Kaiser" in cats:
            excluded.append((title, "PNJ masculin / entité Kaiser PMC"))
            continue

        # Extract infobox metadata
        def get_field(field_name: str) -> str:
            m = re.search(rf"\|\s*{field_name}\s*=\s*([^\n|]*)", wt, re.I)
            return strip_wiki_markup(m.group(1)) if m else ""

        personal_en = get_field("PersonalNameEn")
        family_en = get_field("FamilyNameEn")
        raw_school = get_field("School")
        affiliation = get_field("Affiliation")

        # Determine display name cleanly
        if family_en and personal_en:
            if family_en.lower() == personal_en.lower():
                display_name = personal_en
                short_name = personal_en
            else:
                display_name = f"{family_en} {personal_en}"
                short_name = personal_en
        elif personal_en:
            display_name = personal_en
            short_name = personal_en
        elif family_en:
            display_name = family_en
            short_name = family_en
        else:
            display_name = title
            short_name = title

        # Canonical school classification
        school_key = WIKI_SCHOOL_MAP.get(raw_school.lower().strip(), "")
        if not school_key:
            school_key = "NPC"
            if not affiliation and raw_school and raw_school.lower() not in ("none", "n/a", "unknown"):
                affiliation = raw_school

        candidates.append(
            {
                "wiki_title": title,
                "name": display_name,
                "short_name": short_name,
                "family_name": family_en,
                "school": school_key,
                "affiliation": affiliation,
            }
        )

    # Query imageinfo for File:<title>_00.png and File:<title>_full.png
    file_queries: list[str] = []
    for c in candidates:
        t = c["wiki_title"]
        file_queries.append(f"File:{t}_00.png")
        file_queries.append(f"File:{t}_full.png")

    file_info: dict[str, dict[str, Any]] = {}
    for i in range(0, len(file_queries), 40):
        batch = file_queries[i : i + 40]
        resp = session.get(
            WIKI_API_URL,
            params={
                "action": "query",
                "titles": "|".join(batch),
                "prop": "imageinfo",
                "iiprop": "size|url",
                "format": "json",
            },
            timeout=30,
        )
        resp.raise_for_status()
        for p in resp.json().get("query", {}).get("pages", {}).values():
            if "imageinfo" in p:
                ii = p["imageinfo"][0]
                file_info[p["title"].replace(" ", "_")] = ii

    retained_npcs: list[dict[str, Any]] = []
    for c in candidates:
        t = c["wiki_title"]
        chosen_ii = None
        chosen_file = None
        for suffix in ("_00.png", "_full.png"):
            key = f"File:{t}{suffix}".replace(" ", "_")
            ii = file_info.get(key)
            if ii:
                w, h = ii.get("width", 0), ii.get("height", 0)
                # Exclude small sprites or square busts (e.g. 404x456 portraits)
                if h >= MIN_NPC_SPRITE_HEIGHT:
                    chosen_ii = ii
                    chosen_file = key
                    break

        if not chosen_ii:
            excluded.append((t, f"Aucun sprite en pied haute résolution (_00.png / _full.png >= {MIN_NPC_SPRITE_HEIGHT}px)"))
            continue

        slug = f"npc_{slugify(t)}"
        retained_npcs.append(
            {
                "id": slug,
                "wiki_title": t,
                "name": c["name"],
                "short_name": c["short_name"],
                "family_name": c["family_name"],
                "school": c["school"],
                "affiliation": c["affiliation"],
                "source": "npc",
                "is_npc": True,
                "is_collab": False,
                "sprite_url": chosen_ii["url"],
                "orig_size": f"{chosen_ii['width']}x{chosen_ii['height']}",
                "source_file": chosen_file,
                "slug": slug,
            }
        )

    return retained_npcs, excluded


def download_and_optimize_all_sprites(
    session: requests.Session, items: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    SPRITES_DIR.mkdir(parents=True, exist_ok=True)
    print(f"-> Téléchargement & optimisation de {len(items)} sprites vers {SPRITES_DIR.relative_to(ROOT_DIR)}...")

    def worker(item: dict[str, Any]) -> dict[str, Any]:
        url = item["sprite_url"]
        dest = SPRITES_DIR / f"{item['slug']}.webp"
        last_err: Exception | None = None
        for attempt in range(3):
            try:
                resp = session.get(url, timeout=30)
                resp.raise_for_status()
                ct = resp.headers.get("content-type", "")
                if "image/" not in ct and not resp.content[:4] in (b"\x89PNG", b"RIFF"):
                    raise ValueError(f"Contenu non-image ({ct}) pour {url}")
                w, h, ar, fx = process_and_save_sprite(resp.content, dest)
                result = {
                    "id": item["id"],
                    "name": item["name"],
                    "short_name": item["short_name"],
                    "family_name": item.get("family_name", ""),
                    "school": item["school"],
                    "affiliation": item.get("affiliation", ""),
                    "source": item["source"],
                    "is_npc": item["is_npc"],
                    "is_collab": item["is_collab"],
                    "enabled": True,
                    "sprite": f"assets/sprites/{item['slug']}.webp",
                    "width": w,
                    "height": h,
                    "aspect_ratio": ar,
                    "focal_x": fx,
                }
                if "wiki_title" in item:
                    result["_wiki_title"] = item["wiki_title"]
                    result["_orig_size"] = item.get("orig_size", "")
                return result
            except Exception as exc:
                last_err = exc
                time.sleep(0.8 * (attempt + 1))
        raise RuntimeError(f"Échec téléchargement {item['name']} ({url}): {last_err}")

    results: list[dict[str, Any]] = []
    errors: list[str] = []
    done = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:
        futs = [ex.submit(worker, it) for it in items]
        for fut in concurrent.futures.as_completed(futs):
            done += 1
            try:
                results.append(fut.result())
            except Exception as exc:
                errors.append(str(exc))
            if done % 40 == 0 or done == len(items):
                print(f"   Progression sprites : {done}/{len(items)}")

    if errors:
        print("ERREURS lors du téléchargement des sprites :")
        for e in errors:
            print("  -", e)
        sys.exit(1)

    return results


def create_white_svg_logos() -> dict[str, str]:
    """Generates crisp white fallback SVGs for schools without a SchaleDB PNG logo."""
    svgs = {
        "Kronos": """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
  <circle cx="64" cy="64" r="46" stroke="#FFFFFF" stroke-width="8"/>
  <circle cx="64" cy="64" r="34" stroke="#FFFFFF" stroke-width="3" stroke-dasharray="6 6"/>
  <path d="M64 34V64L84 76" stroke="#FFFFFF" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="64" cy="64" r="6" fill="#FFFFFF"/>
  <path d="M52 10H76M64 10V18" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round"/>
</svg>""",
        "Sakugawa": """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
  <path d="M64 14L75 46L108 46L81 66L92 98L64 78L36 98L47 66L20 46L53 46Z" stroke="#FFFFFF" stroke-width="7" stroke-linejoin="round"/>
  <circle cx="64" cy="62" r="12" fill="#FFFFFF"/>
</svg>""",
        "NPC": """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
  <ellipse cx="64" cy="64" rx="46" ry="22" stroke="#FFFFFF" stroke-width="7"/>
  <ellipse cx="64" cy="64" rx="22" ry="46" stroke="#FFFFFF" stroke-width="7"/>
  <circle cx="64" cy="64" r="10" fill="#FFFFFF"/>
</svg>""",
    }
    written: dict[str, str] = {}
    for school, svg_code in svgs.items():
        path = LOGOS_DIR / f"{school}.svg"
        path.write_text(svg_code, encoding="utf-8")
        written[school] = f"assets/logos/{school}.svg"
    return written


def fetch_school_logos(session: requests.Session, schools_used: set[str]) -> dict[str, str]:
    LOGOS_DIR.mkdir(parents=True, exist_ok=True)
    print("-> Téléchargement & préparation des logos d'académies...")
    logo_map: dict[str, str] = {}

    # Download SchaleDB white PNG logos
    for school in sorted(schools_used):
        url = SCHALEDB_LOGO_URL.format(school=school)
        try:
            resp = session.get(url, timeout=15)
            ct = resp.headers.get("content-type", "")
            if resp.status_code == 200 and "image/" in ct:
                im = Image.open(BytesIO(resp.content)).convert("RGBA")
                # Ensure crisp pure white silhouette preserving alpha
                r, g, b, a = im.split()
                white = Image.new("L", im.size, 255)
                im_white = Image.merge("RGBA", (white, white, white, a))
                dest = LOGOS_DIR / f"{school}.png"
                im_white.save(dest, format="PNG", optimize=True)
                logo_map[school] = f"assets/logos/{school}.png"
        except Exception:
            pass

    # Fallback white SVGs for Kronos, Sakugawa, NPC
    fallback_svgs = create_white_svg_logos()
    for sc, rel in fallback_svgs.items():
        if sc not in logo_map:
            logo_map[sc] = rel

    # Download official SCHALE logo from Blue Archive Wiki for card backs
    try:
        q = session.get(
            WIKI_API_URL,
            params={
                "action": "query",
                "titles": "File:Schale.png",
                "prop": "imageinfo",
                "iiprop": "url",
                "format": "json",
            },
            timeout=15,
        ).json()
        for p in q.get("query", {}).get("pages", {}).values():
            if "imageinfo" in p:
                img_url = p["imageinfo"][0]["url"]
                ir = session.get(img_url, timeout=20)
                ir.raise_for_status()
                im = Image.open(BytesIO(ir.content)).convert("RGBA")
                im.thumbnail((256, 256), Image.Resampling.LANCZOS)
                _, _, _, a = im.split()
                white = Image.new("L", im.size, 255)
                im_white = Image.merge("RGBA", (white, white, white, a))
                im_white.save(LOGOS_DIR / "Schale.png", format="PNG", optimize=True)
                logo_map["Schale"] = "assets/logos/Schale.png"
                break
    except Exception as exc:
        print(f"   [WARN] Logo Schale.png non téléchargé ({exc}), fallback SVG utilisé.")

    print(f"   {len(logo_map)} logos enregistrés dans {LOGOS_DIR.relative_to(ROOT_DIR)}.")
    return logo_map


def main() -> None:
    session = create_session()

    playable, playable_names_lower = fetch_playable_students(session)
    npcs, excluded_npcs = fetch_wiki_npcs(session, playable_names_lower)

    all_items = playable + npcs
    processed = download_and_optimize_all_sprites(session, all_items)

    # Sort by SCHOOL_ORDER, then alphabetically by name
    order_index = {sc: idx for idx, sc in enumerate(SCHOOL_ORDER)}
    processed.sort(
        key=lambda x: (
            order_index.get(x["school"], 999),
            sort_key_name(x["name"]),
        )
    )

    schools_used = {c["school"] for c in processed}
    logo_map = fetch_school_logos(session, schools_used)

    # Build clean final roster entries & collect report details
    retained_npc_report: list[dict[str, Any]] = []
    clean_characters: list[dict[str, Any]] = []
    counts_by_school: dict[str, int] = {}

    for c in processed:
        wiki_t = c.pop("_wiki_title", None)
        orig_sz = c.pop("_orig_size", None)
        if c["is_npc"]:
            retained_npc_report.append(
                {
                    "name": c["name"],
                    "wiki_title": wiki_t,
                    "school": c["school"],
                    "affiliation": c["affiliation"],
                    "orig_size": orig_sz,
                    "final_size": f"{c['width']}x{c['height']}",
                    "focal_x": c["focal_x"],
                }
            )
        counts_by_school[c["school"]] = counts_by_school.get(c["school"], 0) + 1
        clean_characters.append(c)

    # Build schools metadata list in display order
    schools_meta = []
    for sc in SCHOOL_ORDER:
        if sc in counts_by_school:
            schools_meta.append(
                {
                    "id": sc,
                    "label": SCHOOL_DISPLAY_NAMES.get(sc, sc),
                    "logo": logo_map.get(sc, "assets/logos/NPC.svg"),
                    "count": counts_by_school[sc],
                }
            )

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    roster_payload = {
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "total": len(clean_characters),
        "schools": schools_meta,
        "schale_logo": logo_map.get("Schale", "assets/logos/NPC.svg"),
        "characters": clean_characters,
    }
    ROSTER_PATH.write_text(
        json.dumps(roster_payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    # Verify all sprites exist on disk
    missing_sprites = [
        c["sprite"] for c in clean_characters if not (ROOT_DIR / "public" / c["sprite"]).is_file()
    ]

    # Detailed terminal report
    total_global = sum(1 for c in clean_characters if c["source"] == "global" and not c["is_collab"])
    total_jp = sum(1 for c in clean_characters if c["source"] == "jp" and not c["is_collab"])
    total_collab = sum(1 for c in clean_characters if c["is_collab"])
    total_npc = sum(1 for c in clean_characters if c["is_npc"])

    print("\n" + "=" * 72)
    print("RAPPORT DE COLLECTE — BLUE ARCHIVE GUESS WHO")
    print("=" * 72)
    print(f"Total personnages exportés : {len(clean_characters)}")
    print(f"  - Élèves Globale (hors collab) : {total_global}")
    print(f"  - Élèves JP uniquement         : {total_jp}")
    print(f"  - Collaborations               : {total_collab}")
    print(f"  - PNJ (femmes uniquement)      : {total_npc}")
    print(f"  - Sprites manquants sur disque : {len(missing_sprites)}")

    print("\n--- Répartition par école ---")
    for sm in schools_meta:
        sc_npcs = sum(1 for c in clean_characters if c["school"] == sm["id"] and c["is_npc"])
        extra = f" (dont {sc_npcs} PNJ)" if sc_npcs else ""
        print(f"  {sm['label']:18} : {sm['count']:3d}{extra}")

    print(f"\n--- PNJ FEMMES RETENUES ({len(retained_npc_report)}) ---")
    for r in retained_npc_report:
        aff = f" [{r['affiliation']}]" if r["affiliation"] else ""
        print(
            f"  + {r['name']:26} | École: {r['school']:11}{aff:28} | "
            f"{r['orig_size']} -> {r['final_size']} (focal_x={r['focal_x']})"
        )

    print(f"\n--- PNJ EXCLUS ({len(excluded_npcs)}) ---")
    for title, reason in sorted(excluded_npcs, key=lambda x: x[0].lower()):
        print(f"  - {title:30} | Raison : {reason}")

    print("\n" + "=" * 72)
    print(f"Fichier généré : {ROSTER_PATH}")
    if missing_sprites:
        sys.exit(1)


if __name__ == "__main__":
    main()
