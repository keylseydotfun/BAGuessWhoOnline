#!/usr/bin/env python3
"""
Blue Archive Guess Who — Roster & Asset Collector
Fetches playable students from SchaleDB (EN + JP + localization),
official JP/Global release dates & female NPCs from Blue Archive Wiki,
optimizes standing sprites to WebP (reusing cached local sprites unless --force),
generates 160x160 close-up WebP avatars in public/assets/avatars/,
computes framing parameters & overrides, prepares white academy logos,
and writes data/roster.json.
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
AVATARS_DIR = ROOT_DIR / "public" / "assets" / "avatars"
LOGOS_DIR = ROOT_DIR / "public" / "assets" / "logos"
ROSTER_PATH = DATA_DIR / "roster.json"

SCHALEDB_EN_URL = "https://schaledb.com/data/en/students.min.json"
SCHALEDB_JP_URL = "https://schaledb.com/data/jp/students.min.json"
SCHALEDB_LOC_EN_URL = "https://schaledb.com/data/en/localization.min.json"
SCHALEDB_LOC_JP_URL = "https://schaledb.com/data/jp/localization.min.json"
SCHALEDB_PORTRAIT_URL = "https://schaledb.com/images/student/portrait/{id}.webp"
SCHALEDB_ICON_URL = "https://schaledb.com/images/student/icon/{id}.webp"
SCHALEDB_LOGO_URL = "https://schaledb.com/images/schoolicon/{school}.png"
WIKI_API_URL = "https://bluearchive.wiki/w/api.php"

USER_AGENT = "BAGuessWhoOnline/3.0 (local roster asset collector)"

MAX_SPRITE_HEIGHT = 650
ALPHA_THRESHOLD = 15
WEBP_QUALITY = 82
MIN_NPC_SPRITE_HEIGHT = 600
AVATAR_SIZE = 160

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
    "NPC": "NPC",
}

SCHOOL_DISPLAY_NAMES_JP = {
    "Abydos": "アビドス",
    "Gehenna": "ゲヘナ",
    "Trinity": "トリニティ",
    "Millennium": "ミレニアム",
    "Hyakkiyako": "百鬼夜行",
    "Shanhaijing": "山海経",
    "RedWinter": "レッドウィンター",
    "Valkyrie": "ヴァルキューレ",
    "Arius": "アリウス",
    "SRT": "SRT",
    "Highlander": "ハイランダー",
    "WildHunt": "ワイルドハント",
    "Odyssey": "オデュッセイア",
    "Kronos": "クロノス",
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

NPC_AFFILIATION_JP = {
    "General Student Council": "連邦生徒会",
    "Seven Prisoners": "七囚人",
    "Decagrammaton": "デカグラマトン",
    "Gematria": "ゲマトリア",
    "FOX Squad": "FOX小隊",
    "Schale": "シャーレ",
    "Kronos Press Bureau": "クロノス報道部",
    "Abydos Student Council": "アビドス生徒会",
    "Hyakkaryouran": "百花繚乱紛争調停委員会",
    "Nature's Beauty": "花鳥風月部",
    "Angel 24": "エンジェル24",
    "Highlander Supervisory Office": "ハイランダー中央管制センター",
    "Corrections Bureau": "公安局",
    "Prefectural Council": "監督委員会",
    "Genryumon": "玄龍門",
    "Peep Syndicate": "ピープ・シンジケート",
    "Gehenna Heritage League": "ゲヘナ遺産保護連盟",
    "Pseudoscience Club": "疑似科学部",
    "Mouryo": "魍魎百夜",
    "Peking Opera Club": "京劇部",
    "Nicomedia Troop": "ニコメディア部隊",
    "Assembly of Arts": "芸術評議会",
    "Diving Club": "ダイビング部",
    "Cruise Operations Club": "クルーズ運営部",
    "Island": "アイランド",
    "Sick Bay": "医務室",
    "Trident": "トライデント",
}

COLLAB_SCHOOLS = {"Tokiwadai", "Sakugawa", "ETC"}

ALT_TYPE_NORMALIZE: dict[str, str] = {
    "Battle": "Armed",
    "Riding": "Cycling",
    "Pajama": "Pajamas",
    "Idol": "Pop Idol",
}

GLOBAL_RELEASE_OVERRIDES: dict[int, str] = {
    10149: "2026-12-08",  # Toumi Kokoro (Odyssey)
    10150: "2026-12-08",  # Fuchigami Kotone (Odyssey)
    20061: "2026-12-22",  # Kinugawa Kasumi (Swimsuit) (Gehenna)
}

JP_RELEASE_OVERRIDES: dict[int, str] = {
    10156: "2026-12-23",  # Hida Ikumi (Trinity)
    20065: "2026-12-23",  # Makabe Mami (Trinity)
}

CLUB_NAME_FALLBACKS: dict[str, tuple[str, str]] = {
    "GardeningClub": ("Gardening Club", "園芸部"),
}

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
    "Izayoi Nonomi (Swimsuit)": {"focal_x": 47.0, "focal_y": 12.0, "scale": 1.28},
    "Okusora Ayane (Swimsuit)": {"focal_x": 47.5, "focal_y": 12.0, "scale": 1.32},
    "Hinomiya Chinatsu (Hot Spring)": {"focal_x": 56.5, "focal_y": 15.0, "scale": 1.42},
    "Shirasu Azusa (Swimsuit)": {"focal_x": 48.0, "focal_y": 44.0, "scale": 1.42},
    "Akeboshi Himari (Armed)": {"focal_x": 61.5, "focal_y": 0.0, "scale": 1.75},
    "Kosaka Wakamo (Swimsuit)": {"focal_x": 54.0, "focal_y": 34.0, "scale": 1.38},
    "Mizuha Mimori (Swimsuit)": {"focal_x": 53.0, "focal_y": 42.0, "scale": 1.48},
}

EXCLUDED_SPECIAL_NPCS = {
    "ultimate overgod": "Non-canon / April Fools character (Saiba Ao)",
    "saiba ao": "Non-canon / April Fools character (Saiba Ao)",
}

MALE_OR_NON_FEMALE_NPCS = {
    "black suit": "Male / Gematria entity",
    "maestro": "Male / Gematria entity",
    "golconde": "Male / Gematria entity",
    "golconde & decalcomanie": "Male / Gematria entity",
    "decalcomanie": "Male / Gematria entity",
    "francis": "Male / Gematria entity",
    "underground dweller": "Male / Gematria entity",
    "phrenapates": "Male NPC (alternate Sensei)",
    "sensei": "Male protagonist",
    "shiba seki master": "Male NPC",
    "kaiser pmc director": "Male / Kaiser robot",
    "kaiser corporation president": "Male / Kaiser robot",
    "kaiser general": "Male / Kaiser robot",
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


def save_square_avatar_from_image(
    im: Image.Image, dest_path: Path, bias_y: float = 0.5
) -> None:
    im = im.convert("RGBA")
    w, h = im.size
    side = min(w, h)
    left = max(0, (w - side) // 2)
    top = max(0, min(h - side, int((h - side) * bias_y)))
    crop = im.crop((left, top, left + side, top + side))
    resized = crop.resize((AVATAR_SIZE, AVATAR_SIZE), Image.Resampling.LANCZOS)
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    resized.save(dest_path, format="WEBP", quality=WEBP_QUALITY, method=6)


def generate_avatar_from_sprite(
    sprite_path: Path, dest_path: Path, focal_x_pct: float, focal_y_pct: float
) -> None:
    im = Image.open(sprite_path).convert("RGBA")
    w, h = im.size
    side = max(110, min(w, h, int(h * 0.28)))
    cx = int((focal_x_pct / 100.0) * w)
    # Focus near the top head/face area
    cy = int(min(h * 0.22, max(side * 0.45, (focal_y_pct / 100.0) * h * 0.55)))

    left = max(0, min(w - side, cx - side // 2))
    top = max(0, min(h - side, cy - side // 2))
    crop = im.crop((left, top, left + side, top + side))

    bg = Image.new("RGBA", (AVATAR_SIZE, AVATAR_SIZE), (226, 240, 255, 255))
    fg = crop.resize((AVATAR_SIZE, AVATAR_SIZE), Image.Resampling.LANCZOS)
    bg.alpha_composite(fg)
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    bg.save(dest_path, format="WEBP", quality=WEBP_QUALITY, method=6)


def fetch_wiki_release_dates(
    session: requests.Session,
) -> tuple[dict[int, tuple[str | None, str | None]], dict[str, tuple[str | None, str | None]]]:
    print("-> Fetching JP/Global release dates from Blue Archive Wiki...")
    dates_by_id: dict[int, tuple[str | None, str | None]] = {}
    dates_by_wikiname: dict[str, tuple[str | None, str | None]] = {}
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
            wikiname = clean_optional_field(str(row.get("wikiname") or ""))
            if wikiname:
                dates_by_wikiname[wikiname.lower()] = (jp, gl)
        print(f"   Retrieved {len(dates_by_id)} release date records from wiki.")
    except Exception as exc:
        print(f"   [WARN] Could not fetch dates via bucket API ({exc}).")
    return dates_by_id, dates_by_wikiname


def fetch_playable_students(
    session: requests.Session,
    club_loc_en: dict[str, str],
    school_loc_jp: dict[str, str],
    club_loc_jp: dict[str, str],
    release_dates_by_id: dict[int, tuple[str | None, str | None]],
    release_dates_by_name: dict[str, tuple[str | None, str | None]],
) -> tuple[list[dict[str, Any]], set[str]]:
    print("-> Downloading SchaleDB student data (EN + JP)...")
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
    seen_raw_names: set[str] = set()

    for sid, s in sorted(merged.items(), key=lambda kv: int(kv[0])):
        raw_name = (s.get("Name") or "").strip()
        if not raw_name:
            continue

        # Deduplicate dual-stance entries sharing the exact same student name (e.g. Hoshino (Armed) 10098/10099)
        raw_name_key = raw_name.lower()
        if raw_name_key in seen_raw_names:
            continue
        seen_raw_names.add(raw_name_key)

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

        jp_entry = jp_data.get(str(sid), s)
        jp_raw_name = (jp_entry.get("Name") or "").strip()
        jp_family = (jp_entry.get("FamilyName") or "").strip()
        jp_personal = (jp_entry.get("PersonalName") or "").strip()

        m_alt = re.search(r"\(([^)]+)\)", raw_name)
        is_alt = bool(m_alt)

        if is_alt and m_alt:
            raw_alt_en = m_alt.group(1).strip()
            alt_type: str | None = ALT_TYPE_NORMALIZE.get(raw_alt_en, raw_alt_en)

            m_alt_jp = re.search(r"[（(]([^）)]+)[）)]", jp_raw_name)
            alt_type_jp: str | None = m_alt_jp.group(1).strip() if m_alt_jp else alt_type

            if family_name and personal_name:
                base_character_name: str | None = f"{family_name} {personal_name}"
            else:
                base_character_name = raw_name[: m_alt.start()].strip()

            display_name = f"{base_character_name} ({alt_type})"
            short_name = f"{personal_name} ({alt_type})" if personal_name else display_name

            if jp_family and jp_personal and alt_type_jp:
                display_name_jp = f"{jp_family} {jp_personal}（{alt_type_jp}）"
            else:
                display_name_jp = jp_raw_name or display_name
        else:
            alt_type = None
            alt_type_jp = None
            base_character_name = None

            if raw_name == "Shiroko*Terror":
                display_name = "Shiroko Terror"
                short_name = "Shiroko Terror"
            elif family_name and personal_name:
                display_name = f"{family_name} {personal_name}"
                short_name = personal_name
            else:
                display_name = raw_name.replace("*", " ")
                short_name = display_name

            if raw_name == "Shiroko*Terror":
                display_name_jp = jp_raw_name or "シロコ＊テラー"
            elif jp_family and jp_personal:
                display_name_jp = f"{jp_family} {jp_personal}"
            else:
                display_name_jp = jp_raw_name or display_name

        # Permanently exclude third-party collaboration characters (Railgun, Hatsune Miku, etc.)
        if school in COLLAB_SCHOOLS or "hatsune miku" in display_name.lower():
            continue

        raw_club = (s.get("Club") or "").strip()
        fallback_en, fallback_jp = CLUB_NAME_FALLBACKS.get(raw_club, (None, None))
        club_name = clean_optional_field(club_loc_en.get(raw_club)) or fallback_en or clean_optional_field(raw_club)
        club_name_jp = clean_optional_field(club_loc_jp.get(raw_club)) or fallback_jp or club_name
        raw_weapon = clean_optional_field(str(s.get("WeaponType") or ""))
        weapon_type = raw_weapon.upper() if raw_weapon else None

        school_jp = school_loc_jp.get(school, SCHOOL_DISPLAY_NAMES_JP.get(school, school))

        sid_int = int(sid)
        # Strictly look up dates for THIS exact character/alt (never inherit from base student)
        rd_jp, rd_gl = release_dates_by_id.get(
            sid_int, release_dates_by_name.get(raw_name_key, (None, None))
        )
        if not rd_jp and sid_int in JP_RELEASE_OVERRIDES:
            rd_jp = JP_RELEASE_OVERRIDES[sid_int]
        if not gl_released:
            rd_gl = None
        if not rd_gl and sid_int in GLOBAL_RELEASE_OVERRIDES:
            rd_gl = GLOBAL_RELEASE_OVERRIDES[sid_int]

        source = "global" if rd_gl else "jp"

        if not is_alt:
            playable_names_lower.add(raw_name.lower())
            if personal_name:
                playable_names_lower.add(personal_name.lower())
            playable_names_lower.add(display_name.lower())

        selected.append(
            {
                "id": f"student_{sid}",
                "schaledb_id": sid_int,
                "name": display_name,
                "display_name_jp": display_name_jp,
                "short_name": short_name,
                "family_name": family_name,
                "base_character_name": base_character_name,
                "is_alt": is_alt,
                "alt_type": alt_type,
                "alt_type_jp": alt_type_jp,
                "school": school,
                "school_jp": school_jp,
                "affiliation": club_name or "",
                "club_name": club_name,
                "club_name_jp": club_name_jp,
                "weapon_type": weapon_type,
                "age": normalize_age(s.get("CharacterAge")),
                "height": normalize_height(s.get("CharHeightMetric")),
                "birthday": normalize_birthday(s.get("Birthday")),
                "release_date_jp": rd_jp,
                "release_date_global": rd_gl,
                "source": source,
                "is_npc": False,
                "sprite_url": SCHALEDB_PORTRAIT_URL.format(id=sid),
                "avatar_url": SCHALEDB_ICON_URL.format(id=sid),
                "slug": f"s_{sid}_{slugify(display_name)}",
            }
        )

    alt_count = sum(1 for item in selected if item["is_alt"])
    base_count = len(selected) - alt_count
    print(f"   Retained {len(selected)} playable students ({base_count} base + {alt_count} alts, EN+JP).")
    return selected, playable_names_lower


def fetch_wiki_npcs(
    session: requests.Session, playable_names_lower: set[str]
) -> tuple[list[dict[str, Any]], list[tuple[str, str]]]:
    print("-> Querying Blue Archive Wiki (Category:NPC)...")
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
    print(f"   Found {len(titles)} pages in Category:NPC.")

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

        if tl in EXCLUDED_SPECIAL_NPCS:
            excluded.append((title, EXCLUDED_SPECIAL_NPCS[tl]))
            continue

        top_wt = wt[:600]
        is_unused_page = (
            bool(re.search(r"\{\{\s*Unused\s+(?:content|students)", top_wt, re.I))
            or "Pages containing unused contents" in cats
            or "(unused" in tl
            or "unused skin" in tl
            or tl.startswith("unknown student")
        )
        if is_unused_page:
            excluded.append((title, "Unused / leaked content"))
            continue

        if "(" in title and ")" in title:
            base = title.split("(")[0].strip().lower()
            if base in playable_names_lower or any(
                k in tl for k in ("casual", "nurse", "swimsuit", "dress", "bunny", "track", "new year", "maid")
            ):
                excluded.append((title, "Alt outfit of playable student"))
                continue

        if tl in playable_names_lower:
            excluded.append((title, "Already in playable students"))
            continue

        if any(kw in tl for kw in VEHICLE_OR_MOB_KEYWORDS):
            excluded.append((title, "Enemy / vehicle / anonymous mob"))
            continue

        if tl in MALE_OR_NON_FEMALE_NPCS:
            excluded.append((title, MALE_OR_NON_FEMALE_NPCS[tl]))
            continue

        if "Members of Gematria" in cats and tl != "beatrice":
            excluded.append((title, "Male / Gematria entity"))
            continue

        if "kaiser" in tl or "Members of Kaiser" in cats:
            excluded.append((title, "Male / Kaiser PMC entity"))
            continue

        def get_field(field_name: str) -> str:
            m = re.search(rf"\|\s*{field_name}\s*=\s*([^\n|]*)", wt, re.I)
            return strip_wiki_markup(m.group(1)) if m else ""

        personal_en = get_field("PersonalNameEn")
        family_en = get_field("FamilyNameEn")
        personal_jp = get_field("PersonalNameJp")
        family_jp = get_field("FamilyNameJp")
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

        if family_jp and personal_jp:
            display_name_jp = (
                personal_jp if family_jp == personal_jp else f"{family_jp} {personal_jp}"
            )
        elif personal_jp:
            display_name_jp = personal_jp
        elif family_jp:
            display_name_jp = family_jp
        else:
            display_name_jp = display_name

        school_key = WIKI_SCHOOL_MAP.get(raw_school.lower().strip(), "")
        affiliation = raw_club or raw_affiliation
        if not school_key:
            school_key = "NPC"
            if not affiliation and raw_school and raw_school.lower() not in ("none", "n/a", "unknown"):
                affiliation = raw_school

        club_name = clean_optional_field(affiliation)
        club_name_jp = NPC_AFFILIATION_JP.get(club_name, club_name) if club_name else None
        school_jp = SCHOOL_DISPLAY_NAMES_JP.get(school_key, school_key)

        candidates.append(
            {
                "wiki_title": title,
                "name": display_name,
                "display_name_jp": display_name_jp,
                "short_name": short_name,
                "family_name": family_en,
                "school": school_key,
                "school_jp": school_jp,
                "affiliation": club_name or "",
                "club_name": club_name,
                "club_name_jp": club_name_jp,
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
        file_queries.append(f"File:Portrait_{t}.png")
        file_queries.append(f"File:{t}_Icon.png")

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
        for suffix in ("_00.png", "_full.png"):
            key = f"File:{t}{suffix}".replace(" ", "_")
            ii = file_info.get(key)
            if ii and ii.get("height", 0) >= MIN_NPC_SPRITE_HEIGHT:
                chosen_ii = ii
                break

        if not chosen_ii:
            excluded.append((t, f"No high-res full-body sprite (>= {MIN_NPC_SPRITE_HEIGHT}px)"))
            continue

        # Optional close-up wiki portrait/icon
        avatar_url = None
        for av_key in (f"File:Portrait_{t}.png", f"File:{t}_Icon.png"):
            av_ii = file_info.get(av_key.replace(" ", "_"))
            if av_ii and av_ii.get("url"):
                avatar_url = av_ii["url"]
                break

        slug = f"npc_{slugify(t)}"
        retained_npcs.append(
            {
                "id": slug,
                "wiki_title": t,
                "name": c["name"],
                "display_name_jp": c["display_name_jp"],
                "short_name": c["short_name"],
                "family_name": c["family_name"],
                "base_character_name": None,
                "is_alt": False,
                "alt_type": None,
                "alt_type_jp": None,
                "school": c["school"],
                "school_jp": c["school_jp"],
                "affiliation": c["affiliation"],
                "club_name": c["club_name"],
                "club_name_jp": c["club_name_jp"],
                "weapon_type": None,
                "age": c["age"],
                "height": c["height"],
                "birthday": c["birthday"],
                "release_date_jp": None,
                "release_date_global": None,
                "source": "npc",
                "is_npc": True,
                "sprite_url": chosen_ii["url"],
                "avatar_url": avatar_url,
                "slug": slug,
            }
        )

    return retained_npcs, excluded


def prepare_all_assets(
    session: requests.Session, items: list[dict[str, Any]], force_download: bool = False
) -> list[dict[str, Any]]:
    SPRITES_DIR.mkdir(parents=True, exist_ok=True)
    AVATARS_DIR.mkdir(parents=True, exist_ok=True)

    # Remove excluded Saiba Ao and third-party collaboration assets if left on disk
    for obsolete in (
        SPRITES_DIR / "npc_ultimate_overgod.webp",
        AVATARS_DIR / "npc_ultimate_overgod.webp",
        SPRITES_DIR / "s_10079_misaka_mikoto.webp",
        AVATARS_DIR / "s_10079_misaka_mikoto.webp",
        SPRITES_DIR / "s_10080_shokuhou_misaki.webp",
        AVATARS_DIR / "s_10080_shokuhou_misaki.webp",
        SPRITES_DIR / "s_20007_hatsune_miku.webp",
        AVATARS_DIR / "s_20007_hatsune_miku.webp",
        SPRITES_DIR / "s_26011_saten_ruiko.webp",
        AVATARS_DIR / "s_26011_saten_ruiko.webp",
        LOGOS_DIR / "Tokiwadai.png",
        LOGOS_DIR / "Sakugawa.svg",
        LOGOS_DIR / "ETC.png",
    ):
        if obsolete.is_file():
            obsolete.unlink()
            print(f"-> Removed obsolete asset: {obsolete.relative_to(ROOT_DIR)}")

    def worker(item: dict[str, Any]) -> tuple[dict[str, Any], bool, bool]:
        sprite_dest = SPRITES_DIR / f"{item['slug']}.webp"
        sprite_cached = False
        if sprite_dest.is_file() and not force_download:
            w, h, ar, fx_pct = analyze_existing_sprite(sprite_dest)
            sprite_cached = True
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
                        raise ValueError(f"Non-image response ({ct}) for {url}")
                    w, h, ar, fx_pct = process_and_save_sprite(resp.content, sprite_dest)
                    last_err = None
                    break
                except Exception as exc:
                    last_err = exc
                    time.sleep(0.8 * (attempt + 1))
            if last_err is not None:
                raise RuntimeError(f"Failed sprite {item['name']} ({url}): {last_err}")

        override = FRAMING_OVERRIDES.get(item["name"])
        if override:
            focal_x_pct = override["focal_x"]
            focal_y_pct = override["focal_y"]
            scale = override["scale"]
        else:
            focal_x_pct = fx_pct
            focal_y_pct = 24.0
            scale = 1.0

        # Generate / fetch 160x160 close-up WebP avatar
        avatar_dest = AVATARS_DIR / f"{item['slug']}.webp"
        avatar_cached = False
        if avatar_dest.is_file() and not force_download:
            avatar_cached = True
        else:
            avatar_downloaded = False
            av_url = item.get("avatar_url")
            if av_url:
                for attempt in range(2):
                    try:
                        av_resp = session.get(av_url, timeout=20)
                        if av_resp.status_code == 200 and "image/" in av_resp.headers.get("content-type", ""):
                            im_av = Image.open(BytesIO(av_resp.content))
                            save_square_avatar_from_image(im_av, avatar_dest, bias_y=0.25)
                            avatar_downloaded = True
                            break
                    except Exception:
                        time.sleep(0.4)
            if not avatar_downloaded:
                generate_avatar_from_sprite(sprite_dest, avatar_dest, focal_x_pct, focal_y_pct)

        result = {
            "id": item["id"],
            "name": item["name"],
            "display_name_jp": item["display_name_jp"],
            "short_name": item["short_name"],
            "family_name": item.get("family_name", ""),
            "base_character_name": item.get("base_character_name"),
            "is_alt": bool(item.get("is_alt", False)),
            "alt_type": item.get("alt_type"),
            "alt_type_jp": item.get("alt_type_jp"),
            "school": item["school"],
            "school_jp": item["school_jp"],
            "affiliation": item.get("affiliation", ""),
            "club_name": item.get("club_name"),
            "club_name_jp": item.get("club_name_jp"),
            "weapon_type": item.get("weapon_type"),
            "age": item.get("age"),
            "height": item.get("height"),
            "birthday": item.get("birthday"),
            "release_date_jp": item.get("release_date_jp"),
            "release_date_global": item.get("release_date_global"),
            "source": item["source"],
            "is_npc": item["is_npc"],
            "enabled": True,
            "sprite": f"assets/sprites/{item['slug']}.webp",
            "avatar": f"assets/avatars/{item['slug']}.webp",
            "sprite_width": w,
            "sprite_height": h,
            "aspect_ratio": ar,
            "focal_x": round(focal_x_pct, 2),
            "focal_y": round(focal_y_pct, 2),
            "scale": round(scale, 3),
        }
        return result, sprite_cached, avatar_cached

    print(f"-> Processing sprites & avatars for {len(items)} characters...")
    results: list[dict[str, Any]] = []
    errors: list[str] = []
    sp_cached = av_cached = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:
        futs = [ex.submit(worker, it) for it in items]
        for fut in concurrent.futures.as_completed(futs):
            try:
                res, sc, ac = fut.result()
                results.append(res)
                if sc:
                    sp_cached += 1
                if ac:
                    av_cached += 1
            except Exception as exc:
                errors.append(str(exc))

    print(
        f"   Sprites ready: {sp_cached} cached, {len(results) - sp_cached} downloaded. "
        f"Avatars ready: {av_cached} cached, {len(results) - av_cached} generated."
    )
    if errors:
        print("ERRORS while processing assets:")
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
    print("-> Checking academy white logos...")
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
            print(f"   [WARN] Could not download Schale.png ({exc}).")

    print(f"   {len(logo_map)} logos ready in {LOGOS_DIR.relative_to(ROOT_DIR)}.")
    return logo_map


def main() -> None:
    parser = argparse.ArgumentParser(description="Blue Archive Guess Who roster collector")
    parser.add_argument("--force", action="store_true", help="Redownload all sprites, avatars and logos")
    args = parser.parse_args()

    session = create_session()

    print("-> Loading SchaleDB EN & JP localization...")
    loc_en = session.get(SCHALEDB_LOC_EN_URL, timeout=30)
    loc_en.raise_for_status()
    club_loc_en: dict[str, str] = loc_en.json().get("Club", {})

    loc_jp = session.get(SCHALEDB_LOC_JP_URL, timeout=30)
    loc_jp.raise_for_status()
    loc_jp_json = loc_jp.json()
    school_loc_jp: dict[str, str] = loc_jp_json.get("School", {})
    club_loc_jp: dict[str, str] = loc_jp_json.get("Club", {})

    release_dates_by_id, release_dates_by_name = fetch_wiki_release_dates(session)
    playable, playable_names_lower = fetch_playable_students(
        session, club_loc_en, school_loc_jp, club_loc_jp, release_dates_by_id, release_dates_by_name
    )
    npcs, excluded_npcs = fetch_wiki_npcs(session, playable_names_lower)

    all_items = playable + npcs
    processed = prepare_all_assets(session, all_items, force_download=args.force)

    order_index = {sc: idx for idx, sc in enumerate(SCHOOL_ORDER)}
    processed.sort(
        key=lambda x: (
            order_index.get(x["school"], 999),
            sort_key_name(x["base_character_name"] or x["name"]),
            1 if x["is_alt"] else 0,
            sort_key_name(x["alt_type"] or ""),
        )
    )

    schools_used = {c["school"] for c in processed}
    logo_map = fetch_school_logos(session, schools_used, force_download=args.force)

    counts_by_school: dict[str, int] = {}
    for c in processed:
        counts_by_school[c["school"]] = counts_by_school.get(c["school"], 0) + 1

    schools_meta = []
    for sc in SCHOOL_ORDER:
        if sc in counts_by_school:
            schools_meta.append(
                {
                    "id": sc,
                    "label": SCHOOL_DISPLAY_NAMES.get(sc, sc),
                    "label_jp": school_loc_jp.get(sc, SCHOOL_DISPLAY_NAMES_JP.get(sc, sc)),
                    "logo": logo_map.get(sc, "assets/logos/NPC.svg"),
                    "count": counts_by_school[sc],
                }
            )

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    roster_payload = {
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "total": len(processed),
        "schools": schools_meta,
        "schale_logo": logo_map.get("Schale", "assets/logos/NPC.svg"),
        "characters": processed,
    }
    ROSTER_PATH.write_text(
        json.dumps(roster_payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    missing_sprites = [
        c["sprite"] for c in processed if not (ROOT_DIR / "public" / c["sprite"]).is_file()
    ]
    missing_avatars = [
        c["avatar"] for c in processed if not (ROOT_DIR / "public" / c["avatar"]).is_file()
    ]

    alts_list = [c for c in processed if c["is_alt"]]
    base_list = [c for c in processed if not c["is_alt"] and not c["is_npc"]]
    npc_list = [c for c in processed if c["is_npc"]]
    alt_type_counts: dict[str, int] = {}
    for a in alts_list:
        at = a["alt_type"] or "Unknown"
        alt_type_counts[at] = alt_type_counts.get(at, 0) + 1
    missing_alt_jp_dates = [a["name"] for a in alts_list if not a["release_date_jp"]]
    jp_only_alts = [a["name"] for a in alts_list if not a["release_date_global"]]
    wide_alts = [(a["name"], a["aspect_ratio"]) for a in alts_list if a["aspect_ratio"] > 1.35]

    print("\n" + "=" * 72)
    print("ROSTER COLLECTION REPORT — BLUE ARCHIVE GUESS WHO")
    print("=" * 72)
    print(f"Total characters: {len(processed)} ({len(base_list)} base + {len(alts_list)} alts + {len(npc_list)} NPCs)")
    print(f"  - Missing sprites : {len(missing_sprites)}")
    print(f"  - Missing avatars : {len(missing_avatars)}")
    print(f"  - Excluded NPCs   : {len(excluded_npcs)}")
    print(f"Alts breakdown by alt_type ({len(alt_type_counts)} types):")
    for at, cnt in sorted(alt_type_counts.items(), key=lambda kv: (-kv[1], kv[0])):
        print(f"  - {at:18s}: {cnt}")
    print(f"Alts without JP release date   : {len(missing_alt_jp_dates)} {missing_alt_jp_dates}")
    print(f"Alts without GL release date   : {len(jp_only_alts)} (JP-only)")
    if wide_alts:
        print(f"Wide alt sprites (AR > 1.35)   : {wide_alts}")
    print("=" * 72)

    if missing_sprites or missing_avatars:
        sys.exit(1)


if __name__ == "__main__":
    main()
