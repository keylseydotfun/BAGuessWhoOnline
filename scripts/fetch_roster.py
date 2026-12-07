#!/usr/bin/env python3
"""
Blue Archive Guess Who — Roster & Asset Collector
Fetches playable students from SchaleDB (EN + JP fallback + localization),
official JP/Global release dates & female NPCs from Blue Archive Wiki,
optimizes standing sprites to WebP (skipping already cached local sprites
unless --force is passed), computes framing parameters & overrides,
prepares white academy logos, and writes data/roster.json.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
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
SCHALEDB_LOC_URL = "https://schaledb.com/data/en/localization.min.json"
SCHALEDB_PORTRAIT_URL = "https://schaledb.com/images/student/portrait/{id}.webp"
SCHALEDB_LOGO_URL = "https://schaledb.com/images/schoolicon/{school}.png"
WIKI_API_URL = "https://bluearchive.wiki/w/api.php"

USER_AGENT = "BAGuessWhoOnline/2.0 (local roster asset collector)"

MAX_SPRITE_HEIGHT = 650
ALPHA_THRESHOLD = 15
WEBP_QUALITY = 82
MIN_NPC_SPRITE_HEIGHT = 600

# Canonical school ordering: main academies -> minor academies -> collabs -> NPC
SCHOOL_ORDER = [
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
    "Highlander",
    "WildHunt",
    "Odyssey",
    "Kronos",
    "Tokiwadai",
    "Sakugawa",
    "ETC",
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

# Explicit framing overrides (focal_x / focal_y in %, scale multiplier) for wide,
# winged, prop-heavy, or asymmetric sprites so face & body stay dead-center in 7:10 cards.
FRAMING_OVERRIDES: dict[str, dict[str, float]] = {
    "Asakusa Natsuki": {"focal_x": 26.5, "focal_y": 54.0, "scale": 1.45},
    "Beatrice": {"focal_x": 41.0, "focal_y": 18.0, "scale": 1.12},
    "Sorasaki Hina": {"focal_x": 46.0, "focal_y": 24.0, "scale": 1.08},
    "Hanekawa Hasumi": {"focal_x": 50.0, "focal_y": 24.0, "scale": 1.04},
    "Kei": {"focal_x": 32.0, "focal_y": 24.0, "scale": 1.05},
    "Asahina Pina": {"focal_x": 57.0, "focal_y": 24.0, "scale": 1.04},
    "Kadenokouji Yukari": {"focal_x": 43.0, "focal_y": 24.0, "scale": 1.04},
    "Shizuyama Mashiro": {"focal_x": 59.0, "focal_y": 56.0, "scale": 1.22},
    "Goryou Nagusa": {"focal_x": 49.0, "focal_y": 24.0, "scale": 1.02},
    "Hakari Atsuko": {"focal_x": 34.0, "focal_y": 24.0, "scale": 1.06},
    "Nanakado Ayame": {"focal_x": 50.0, "focal_y": 24.0, "scale": 1.0},
    "Konoe Mina": {"focal_x": 50.0, "focal_y": 24.0, "scale": 1.0},
    "Saiba Momoi": {"focal_x": 65.0, "focal_y": 24.0, "scale": 1.06},
    "Tendou Aris": {"focal_x": 47.0, "focal_y": 24.0, "scale": 1.04},
    "Kakudate Karin": {"focal_x": 61.0, "focal_y": 24.0, "scale": 1.04},
    "Takanosu Suiko": {"focal_x": 56.0, "focal_y": 24.0, "scale": 1.06},
    "Kasuga Tsubaki": {"focal_x": 45.0, "focal_y": 24.0, "scale": 1.04},
    "Kenzaki Tsurugi": {"focal_x": 51.0, "focal_y": 24.0, "scale": 1.02},
    "Renkawa Cherino": {"focal_x": 50.0, "focal_y": 24.0, "scale": 1.02},
    "Malkuth": {"focal_x": 43.0, "focal_y": 24.0, "scale": 1.04},
    "Izayoi Nonomi": {"focal_x": 44.0, "focal_y": 24.0, "scale": 1.02},
    "Nekozuka Hibiki": {"focal_x": 42.0, "focal_y": 24.0, "scale": 1.02},
    "Konuri Maki": {"focal_x": 56.0, "focal_y": 24.0, "scale": 1.02},
    "Kurosaki Koyuki": {"focal_x": 56.0, "focal_y": 24.0, "scale": 1.02},
}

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
    val = re.sub(r"\s+", " ", val)
    return val.strip()


def clean_optional_field(val: str | None) -> str | None:
    if not val:
        return None
    s = val.strip()
    if not s or s.lower() in {"none", "unknown", "n/a", "?", "??", "???", "-", "—", "emptyclub"}:
        return None
    return s


def normalize_age(val: str | None) -> str | None:
    s = clean_optional_field(val)
    if not s:
        return None
    # e.g. "16 years old" -> "16"
    m = re.match(r"^(\d+)(?:\s*(?:years?\s*old|ans?))?$", s, re.I)
    if m:
        return m.group(1)
    return s


def normalize_height(val: str | None) -> str | None:
    s = clean_optional_field(val)
    if not s:
        return None
    m = re.match(r"^(\d+(?:\.\d+)?)\s*cm$", s, re.I)
    if m:
        return f"{m.group(1)} cm"
    if re.match(r"^\d+(?:\.\d+)?$", s):
        return f"{s} cm"
    return s


def normalize_birthday(val: str | None) -> str | None:
    s = clean_optional_field(val)
    if not s:
        return None
    # Strip English ordinal suffixes: "March 12th" -> "March 12"
    s = re.sub(r"(\d+)(?:st|nd|rd|th)\b", r"\1", s)
    return s


def compute_focal_x_pct(im: Image.Image) -> float:
    w, h = im.size
    top_h = max(1, int(h * 0.65))
    top_alpha = im.crop((0, 0, w, top_h)).getchannel("A")
    alpha_bytes = top_alpha.tobytes()

    col_sums = [0] * w
    for y in range(top_h):
        row_offset = y * w
        row = alpha_bytes[row_offset : row_offset + w]
        for x, a in enumerate(row):
            if a > ALPHA_THRESHOLD:
                col_sums[x] += a

    total_weight = 0
    weighted_x = 0
    for x, col_w in enumerate(col_sums):
        if col_w:
            total_weight += col_w
            weighted_x += x * col_w

    if total_weight > 0:
        fx = (weighted_x / total_weight + 0.5) / w
    else:
        fx = 0.5
    return round(max(15.0, min(85.0, fx * 100.0)), 2)


def analyze_existing_sprite(path: Path) -> tuple[int, int, float, float]:
    im = Image.open(path).convert("RGBA")
    w, h = im.size
    aspect_ratio = round(w / h, 4) if h > 0 else 0.7
    focal_x_pct = compute_focal_x_pct(im)
    return w, h, aspect_ratio, focal_x_pct


def process_and_save_sprite(raw_bytes: bytes, dest_path: Path) -> tuple[int, int, float, float]:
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

    focal_x_pct = compute_focal_x_pct(im)
    aspect_ratio = round(w / h, 4) if h > 0 else 0.7

    dest_path.parent.mkdir(parents=True, exist_ok=True)
    im.save(dest_path, format="WEBP", quality=WEBP_QUALITY, method=6)
    return w, h, aspect_ratio, focal_x_pct


def fetch_wiki_release_dates(session: requests.Session) -> dict[int, tuple[str | None, str | None]]:
    print("-> Récupération des dates de sortie JP/Globale via Blue Archive Wiki...")
    dates_by_id: dict[int, tuple[str | None, str | None]] = {}
    try:
        query = "bucket('characters').select('id','wikiname','release_date','release_date_gl').limit(500).run()"
        resp = session.get(
            WIKI_API_URL,
            params={"action": "bucket", "query": query, "format": "json"},
            timeout=30,
        )
        resp.raise_for_status()
        rows = resp.json().get("bucket", [])
        for row in rows:
            sid = row.get("id")
            if sid is None:
                continue
            jp = clean_optional_field(str(row.get("release_date") or ""))
            gl = clean_optional_field(str(row.get("release_date_gl") or ""))
            dates_by_id[int(sid)] = (jp, gl)
        print(f"   {len(dates_by_id)} fiches de dates récupérées depuis le wiki.")
    except Exception as exc:
        print(f"   [WARN] Impossible de récupérer les dates via bucket API ({exc}).")
    return dates_by_id


def fetch_playable_students(
    session: requests.Session,
    club_loc: dict[str, str],
    release_dates: dict[int, tuple[str | None, str | None]],
) -> tuple[list[dict[str, Any]], set[str]]:
    print("-> Téléchargement des données SchaleDB (EN + JP)...")
    r_en = session.get(SCHALEDB_EN_URL, timeout=30)
    r_en.raise_for_status()
    en_data = r_en.json()

    r_jp = session.get(SCHALEDB_JP_URL, timeout=30)
    r_jp.raise_for_status()
    jp_data = r_jp.json()

    merged: dict[str, dict[str, Any]] = {}
    for sid, entry in jp_data.items():
        merged[str(sid)] = entry
    for sid, entry in en_data.items():
        merged[str(sid)] = entry

    selected: list[dict[str, Any]] = []
    playable_names_lower: set[str] = set()

    for sid, s in sorted(merged.items(), key=lambda kv: int(kv[0])):
        raw_name = (s.get("Name") or "").strip()
        if not raw_name or "(" in raw_name or ")" in raw_name:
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

        raw_club = (s.get("Club") or "").strip()
        localized_club = club_loc.get(raw_club, raw_club)
        club_name = clean_optional_field(localized_club)

        sid_int = int(sid)
        rd_jp, rd_gl = release_dates.get(sid_int, (None, None))
        if not gl_released:
            rd_gl = None

        playable_names_lower.add(raw_name.lower())
        if personal_name:
            playable_names_lower.add(personal_name.lower())
        playable_names_lower.add(display_name.lower())

        selected.append(
            {
                "id": f"student_{sid}",
                "schaledb_id": sid_int,
                "name": display_name,
                "short_name": short_name,
                "family_name": family_name,
                "school": school,
                "affiliation": club_name or "",
                "club_name": club_name,
                "age": normalize_age(s.get("CharacterAge")),
                "height": normalize_height(s.get("CharHeightMetric")),
                "birthday": normalize_birthday(s.get("Birthday")),
                "release_date_jp": rd_jp,
                "release_date_global": rd_gl,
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
        wt = p.get("revisions", [{}])[0].get("slots", {}).get("main", {}).get("*", "")
        cats = {c["title"].replace("Category:", "") for c in p.get("categories", [])}
        tl = title.lower().strip()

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

        if any(kw in tl for kw in VEHICLE_OR_MOB_KEYWORDS):
            excluded.append((title, "Ennemi / véhicule / mob anonyme"))
            continue

        if tl in MALE_OR_NON_FEMALE_NPCS:
            excluded.append((title, MALE_OR_NON_FEMALE_NPCS[tl]))
            continue

        if "Members of Gematria" in cats and tl != "beatrice":
            excluded.append((title, "PNJ masculin / entité Gematria"))
            continue

        if "kaiser" in tl or "Members of Kaiser" in cats:
            excluded.append((title, "PNJ masculin / entité Kaiser PMC"))
            continue

        def get_field(field_name: str) -> str:
            m = re.search(rf"\|\s*{field_name}\s*=\s*([^\n|]*)", wt, re.I)
            return strip_wiki_markup(m.group(1)) if m else ""

        personal_en = get_field("PersonalNameEn")
        family_en = get_field("FamilyNameEn")
        raw_school = get_field("School")
        raw_affiliation = get_field("Affiliation")
        raw_club = get_field("Club")
        raw_age = get_field("Age")
        raw_height = get_field("Height")
        raw_birthday = get_field("Birthday")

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

        school_key = WIKI_SCHOOL_MAP.get(raw_school.lower().strip(), "")
        affiliation = raw_club or raw_affiliation
        if not school_key:
            school_key = "NPC"
            if not affiliation and raw_school and raw_school.lower() not in ("none", "n/a", "unknown"):
                affiliation = raw_school

        club_name = clean_optional_field(affiliation)

        candidates.append(
            {
                "wiki_title": title,
                "name": display_name,
                "short_name": short_name,
                "family_name": family_en,
                "school": school_key,
                "affiliation": club_name or "",
                "club_name": club_name,
                "age": normalize_age(raw_age),
                "height": normalize_height(raw_height),
                "birthday": normalize_birthday(raw_birthday),
            }
        )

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
            if ii and ii.get("height", 0) >= MIN_NPC_SPRITE_HEIGHT:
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
                "club_name": c["club_name"],
                "age": c["age"],
                "height": c["height"],
                "birthday": c["birthday"],
                "release_date_jp": None,
                "release_date_global": None,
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


def prepare_all_sprites(
    session: requests.Session, items: list[dict[str, Any]], force_download: bool = False
) -> list[dict[str, Any]]:
    SPRITES_DIR.mkdir(parents=True, exist_ok=True)
    cached_count = 0
    downloaded_count = 0

    def worker(item: dict[str, Any]) -> tuple[dict[str, Any], bool]:
        dest = SPRITES_DIR / f"{item['slug']}.webp"
        was_cached = False
        if dest.is_file() and not force_download:
            w, h, ar, fx_pct = analyze_existing_sprite(dest)
            was_cached = True
        else:
            url = item["sprite_url"]
            last_err: Exception | None = None
            w = h = 0
            ar = 0.7
            fx_pct = 50.0
            for attempt in range(3):
                try:
                    resp = session.get(url, timeout=30)
                    resp.raise_for_status()
                    ct = resp.headers.get("content-type", "")
                    if "image/" not in ct and not resp.content[:4] in (b"\x89PNG", b"RIFF"):
                        raise ValueError(f"Contenu non-image ({ct}) pour {url}")
                    w, h, ar, fx_pct = process_and_save_sprite(resp.content, dest)
                    last_err = None
                    break
                except Exception as exc:
                    last_err = exc
                    time.sleep(0.8 * (attempt + 1))
            if last_err is not None:
                raise RuntimeError(f"Échec téléchargement {item['name']} ({url}): {last_err}")

        # Apply FRAMING_OVERRIDES if defined for this character
        override = FRAMING_OVERRIDES.get(item["name"])
        if override:
            focal_x_pct = override["focal_x"]
            focal_y_pct = override["focal_y"]
            scale = override["scale"]
        else:
            focal_x_pct = fx_pct
            focal_y_pct = 24.0
            scale = 1.0

        result = {
            "id": item["id"],
            "name": item["name"],
            "short_name": item["short_name"],
            "family_name": item.get("family_name", ""),
            "school": item["school"],
            "affiliation": item.get("affiliation", ""),
            "club_name": item.get("club_name"),
            "age": item.get("age"),
            "height": item.get("height"),
            "birthday": item.get("birthday"),
            "release_date_jp": item.get("release_date_jp"),
            "release_date_global": item.get("release_date_global"),
            "source": item["source"],
            "is_npc": item["is_npc"],
            "is_collab": item["is_collab"],
            "enabled": True,
            "sprite": f"assets/sprites/{item['slug']}.webp",
            "sprite_width": w,
            "sprite_height": h,
            "aspect_ratio": ar,
            "focal_x": round(focal_x_pct, 2),
            "focal_y": round(focal_y_pct, 2),
            "scale": round(scale, 3),
        }
        if "wiki_title" in item:
            result["_wiki_title"] = item["wiki_title"]
            result["_orig_size"] = item.get("orig_size", "")
        return result, was_cached

    print(f"-> Traitement de {len(items)} sprites (cache local réutilisé si présent)...")
    results: list[dict[str, Any]] = []
    errors: list[str] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:
        futs = [ex.submit(worker, it) for it in items]
        for fut in concurrent.futures.as_completed(futs):
            try:
                res, was_cached = fut.result()
                results.append(res)
                if was_cached:
                    cached_count += 1
                else:
                    downloaded_count += 1
            except Exception as exc:
                errors.append(str(exc))

    print(f"   Sprites prêts : {cached_count} depuis le cache local, {downloaded_count} téléchargés.")
    if errors:
        print("ERREURS lors du traitement des sprites :")
        for e in errors:
            print("  -", e)
        sys.exit(1)

    return results


def create_white_svg_logos() -> dict[str, str]:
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
        if not path.is_file():
            path.write_text(svg_code, encoding="utf-8")
        written[school] = f"assets/logos/{school}.svg"
    return written


def fetch_school_logos(
    session: requests.Session, schools_used: set[str], force_download: bool = False
) -> dict[str, str]:
    LOGOS_DIR.mkdir(parents=True, exist_ok=True)
    print("-> Vérification / préparation des logos d'académies...")
    logo_map: dict[str, str] = {}

    for school in sorted(schools_used):
        dest = LOGOS_DIR / f"{school}.png"
        if dest.is_file() and not force_download:
            logo_map[school] = f"assets/logos/{school}.png"
            continue
        url = SCHALEDB_LOGO_URL.format(school=school)
        try:
            resp = session.get(url, timeout=15)
            ct = resp.headers.get("content-type", "")
            if resp.status_code == 200 and "image/" in ct:
                im = Image.open(BytesIO(resp.content)).convert("RGBA")
                _, _, _, a = im.split()
                white = Image.new("L", im.size, 255)
                im_white = Image.merge("RGBA", (white, white, white, a))
                im_white.save(dest, format="PNG", optimize=True)
                logo_map[school] = f"assets/logos/{school}.png"
        except Exception:
            pass

    fallback_svgs = create_white_svg_logos()
    for sc, rel in fallback_svgs.items():
        if sc not in logo_map:
            logo_map[sc] = rel

    schale_dest = LOGOS_DIR / "Schale.png"
    if schale_dest.is_file() and not force_download:
        logo_map["Schale"] = "assets/logos/Schale.png"
    else:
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
                    ir = session.get(p["imageinfo"][0]["url"], timeout=20)
                    ir.raise_for_status()
                    im = Image.open(BytesIO(ir.content)).convert("RGBA")
                    im.thumbnail((256, 256), Image.Resampling.LANCZOS)
                    _, _, _, a = im.split()
                    white = Image.new("L", im.size, 255)
                    im_white = Image.merge("RGBA", (white, white, white, a))
                    im_white.save(schale_dest, format="PNG", optimize=True)
                    logo_map["Schale"] = "assets/logos/Schale.png"
                    break
        except Exception as exc:
            print(f"   [WARN] Logo Schale.png non téléchargé ({exc}).")

    print(f"   {len(logo_map)} logos prêts dans {LOGOS_DIR.relative_to(ROOT_DIR)}.")
    return logo_map


def main() -> None:
    parser = argparse.ArgumentParser(description="Blue Archive Guess Who roster collector")
    parser.add_argument("--force", action="store_true", help="Retélécharger tous les sprites et logos")
    args = parser.parse_args()

    session = create_session()

    print("-> Chargement des localisations SchaleDB (noms de clubs)...")
    loc_resp = session.get(SCHALEDB_LOC_URL, timeout=30)
    loc_resp.raise_for_status()
    club_loc: dict[str, str] = loc_resp.json().get("Club", {})

    release_dates = fetch_wiki_release_dates(session)
    playable, playable_names_lower = fetch_playable_students(session, club_loc, release_dates)
    npcs, excluded_npcs = fetch_wiki_npcs(session, playable_names_lower)

    all_items = playable + npcs
    processed = prepare_all_sprites(session, all_items, force_download=args.force)

    order_index = {sc: idx for idx, sc in enumerate(SCHOOL_ORDER)}
    processed.sort(
        key=lambda x: (
            order_index.get(x["school"], 999),
            sort_key_name(x["name"]),
        )
    )

    schools_used = {c["school"] for c in processed}
    logo_map = fetch_school_logos(session, schools_used, force_download=args.force)

    clean_characters: list[dict[str, Any]] = []
    counts_by_school: dict[str, int] = {}
    for c in processed:
        c.pop("_wiki_title", None)
        c.pop("_orig_size", None)
        counts_by_school[c["school"]] = counts_by_school.get(c["school"], 0) + 1
        clean_characters.append(c)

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

    missing_sprites = [
        c["sprite"] for c in clean_characters if not (ROOT_DIR / "public" / c["sprite"]).is_file()
    ]
    with_jp_date = sum(1 for c in clean_characters if c["release_date_jp"])
    with_gl_date = sum(1 for c in clean_characters if c["release_date_global"])
    with_club = sum(1 for c in clean_characters if c["club_name"])
    overrides_applied = sum(1 for c in clean_characters if c["name"] in FRAMING_OVERRIDES)

    print("\n" + "=" * 72)
    print("RAPPORT DE MISE À JOUR — BLUE ARCHIVE GUESS WHO")
    print("=" * 72)
    print(f"Total personnages : {len(clean_characters)} (sprites manquants : {len(missing_sprites)})")
    print(f"  - Clubs lisibles renseignés : {with_club}")
    print(f"  - Dates de sortie JP        : {with_jp_date} / {len(playable)} jouables")
    print(f"  - Dates de sortie Globale   : {with_gl_date}")
    print(f"  - FRAMING_OVERRIDES appliqués : {overrides_applied}")
    print(f"  - PNJ exclus : {len(excluded_npcs)}")
    print("=" * 72)

    if missing_sprites:
        sys.exit(1)


if __name__ == "__main__":
    main()
