"""Canonical DEV image placement shared by stage-art preparation tools."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
DEV_ROOT = ROOT / "art/dev-runtime/img"
BUILDINGS = {
    "sakura-pass": {"shrine-pavilion", "mountain-house", "tea-house", "worship-hall", "storehouse"},
    "bamboo-maze": {"tea-house", "produce-house", "wagashi-shop", "bamboo-craft-workshop", "mountain-shrine", "bamboo-inn"},
    "hyakki-kyoto": {"grocery", "sweets-house", "noodle-house", "tea-house", "three-tier-pagoda", "cloth-merchant", "market-shrine", "rear-townhouses"},
    "snow-temple": {"shrine", "temple", "octagonal-shrine"},
    "spirit-ferry": {"ticket-pavilion", "postal-shop", "river-shrine", "boathouse", "dockside-inn"},
    "yomi": {"pavilion", "palace", "bell-tower"},
}

def runtime_path(stage, relative):
    p = Path(relative)
    n = p.name
    if not re.fullmatch(r"[a-z0-9_-]+\.webp", n):
        raise ValueError(f"Invalid DEV runtime filename: {relative}")
    identifier = n.split("__", 1)[0]
    if p.parts[:2] == ("characters", "poses"):
        return DEV_ROOT / "enemies" / identifier / n
    if p.parts[:2] == ("characters", "vfx"):
        return DEV_ROOT / "vfx/enemies" / identifier / n
    if p.parts[0] == "scene":
        role = p.stem.split("__", 1)[-1]
        category = "tiles" if re.search(r"__(?:perimeter-)?ground", n) else ("objects" if role in BUILDINGS.get(stage, set()) else "scene")
        return DEV_ROOT / "stages" / stage / category / n
    raise ValueError(f"Unknown DEV image category: {relative}")
