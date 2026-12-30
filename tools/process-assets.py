#!/usr/bin/env python3
"""Convert the original art and sounds into small web files.

    python3 tools/process-assets.py            images and sounds
    python3 tools/process-assets.py images     images only (needs Pillow)
    python3 tools/process-assets.py audio      sounds only (needs ffmpeg, or FFMPEG=/path/to/it)

Writes public/sprites, public/audio and src/data/sprites.json (size of each sprite in tiles).
"""
import json
import os
import re
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "MazeRush-org" / "Assets"
SPRITES_OUT = ROOT / "public" / "sprites"
AUDIO_OUT = ROOT / "public" / "audio"
MANIFEST = ROOT / "src" / "data" / "sprites.json"

TILE = 108    # pixels per tile on the 1920x1080 canvas
DETAIL = 2    # characters and items are also shown larger on the instruction screens

# name: (source, scale the original applies to the object)
CHARACTER, ITEM, FACTORY, TELEPORTER = (0.9, 0.9), (0.5, 0.5), (1.4, 1.8), (0.6, 0.6)
WORLD = {
    "player-down": ("Sprites/Characters/Player/Down.png", CHARACTER),
    "player-side": ("Sprites/Characters/Player/Side.png", CHARACTER),
    "player-up": ("Sprites/Characters/Player/Up.png", CHARACTER),
    **{f"monster-{name}": (f"Sprites/Characters/Monsters/{source}.png", CHARACTER) for name, source in {
        "rhino": "Rhino", "wildSniffer": "WildSniffer", "goblin": "Goblin",
        "spook": "Spook", "raptorbot": "Raptorbot", "undead": "Undead"}.items()},
    **{f"factory-{name}": (f"Sprites/Monster Factories/{source}Factory.png", FACTORY) for name, source in {
        "rhino": "Rhino", "wildSniffer": "WildSniffer", "goblin": "Goblin",
        "spook": "Spook", "raptorbot": "Raptorbot", "undead": "Undead"}.items()},
    **{f"item-{name}": (f"Sprites/Items/Collectibles/{source}.png", ITEM) for name, source in {
        "bomb": "Bomb", "banana": "Banana Skin", "blade": "Blade",
        "spell": "Spell", "gun": "Gun", "laserGun": "Laser Gun"}.items()},
    **{f"used-{name}": (f"Sprites/Items/Used/Used {source}.png", ITEM) for name, source in {
        "bomb": "Bomb", "banana": "Banana Skin", "blade": "Blade", "spell": "Spell"}.items()},
    "shot-bullet": ("Sprites/Items/Projectiles/Bullet.png", ITEM),
    "shot-laser": ("Sprites/Items/Projectiles/Laser Beam.png", ITEM),
    "shot-axe": ("Sprites/Items/Projectiles/Axe.png", ITEM),
    "teleporter-blue": ("Sprites/Teleports/Artifact.png", TELEPORTER),
    "teleporter-red": ("Sprites/Teleports/Dot_A.png", TELEPORTER),
    "teleporter-indigo": ("Sprites/Teleports/Dot_B.png", TELEPORTER),
}
TILES = {
    "tile-wall": "Tiles/LeafyWalls.png",
    "tile-wood": "Tiles/Decor_Tile_A_05.png",
    "tile-wood-edge": "Tiles/Decor_Tile_A_06.png",
    "tile-wood-plank": "Tiles/Decor_Tile_A_09.png",
    "tile-sand": "Sprites/Items/Inventory/Walls/Ground_Tile_02_A.png",
}
SHEET_TILE = ("tile-dirt", "Tiles/Tile.png", "Tile_44")
# name: (source, size in canvas pixels, draw as a plain white shape)
UI = {
    "ui-menu-background": ("Sprites/main_menu_bg.png", (1920, 1080), False),
    "ui-end-background": ("Scenes/bg2.jpg", (390, 260), False),
    "ui-button": ("Sprites/Block_C_01.png", (256, 128), False),
    "ui-hotbar": ("Sprites/hotbarBackground.png", (591, 126), False),
    # The original borders are dark. White ones can take any colour in the game.
    "ui-slot": ("Sprites/square_ring.png", (126, 126), True),
    "ui-slot-selected": ("Sprites/square_ring_highlighted.png", (138, 138), True),
}
IDLE_FRAMES, IDLE_COLUMNS, IDLE_SIZE = 30, 6, 240

SOUNDS = {
    "music": "bg.mp3", "victory": "opener.wav", "defeat": "defeat.wav",
    "pickup": "collect.wav", "drop": "throw.mp3", "spell-drop": "spell_drop.wav",
    "shoot": "bullet_2.wav", "explosion": "bombs.wav", "teleport": "teleport.wav", "axe": "axe.mp3",
    "rhino-chase": "rhino_1.wav", "rhino-death": "slip.wav",
    "wildSniffer-chase": "wildSniffer.mp3", "wildSniffer-death": "death_wildSniffer.wav",
    "goblin-chase": "goblin.wav", "goblin-death": "death_goblin.wav",
    "spook-chase": "spook.mp3", "spook-death": "spookDeath.mp3",
    "raptorbot-chase": "robot.mp3", "raptorbot-death": "robotDeath.mp3",
    "undead-chase": "witch_2.wav", "undead-death": "death_witch.wav",
}


def process_images():
    from PIL import Image

    def load(source):
        return Image.open(ASSETS / source).convert("RGBA")

    def meta(source):
        return (ASSETS / f"{source}.meta").read_text()

    def pixels_per_tile(source):
        return float(re.search(r"spritePixelsToUnits: (.*)", meta(source))[1])

    pool, saves = ThreadPoolExecutor(4), []

    def save(image, name):
        saves.append(pool.submit(image.save, SPRITES_OUT / f"{name}.webp", quality=85, method=6))

    SPRITES_OUT.mkdir(parents=True, exist_ok=True)
    sizes = {}

    def add(name, image, width, height, detail):
        """width and height are in tiles. Images are never enlarged beyond the original."""
        zoom = min(detail, max(1, image.width / (width * TILE)))
        size = (round(width * TILE * zoom), round(height * TILE * zoom))
        save(image.resize(size, Image.Resampling.LANCZOS), name)
        sizes[name] = {"w": round(width, 3), "h": round(height, 3)}

    for name, (source, (scale_x, scale_y)) in WORLD.items():
        image, ppu = load(source), pixels_per_tile(source)
        add(name, image, image.width / ppu * scale_x, image.height / ppu * scale_y, DETAIL)
    for name, source in TILES.items():
        image, ppu = load(source), pixels_per_tile(source)
        add(name, image, image.width / ppu, image.height / ppu, 1)

    name, source, sprite = SHEET_TILE
    block = next(b for b in meta(source).split("- serializedVersion: 2")
                 if re.search(rf"name: {sprite}\n", b))
    x, y, w, h = (int(re.search(rf"\n\s+{key}: (\d+)", block)[1]) for key in ("x", "y", "width", "height"))
    sheet = load(source)
    tile = sheet.crop((x, sheet.height - y - h, x + w, sheet.height - y))
    save(tile.resize((TILE, TILE), Image.Resampling.BILINEAR), name)  # smoothed, as in the original
    sizes[name] = {"w": 1, "h": 1}

    for name, (source, size, white) in UI.items():
        image = load(source).resize(size, Image.Resampling.LANCZOS)
        if white:
            shape = Image.new("RGBA", size, "white")
            shape.putalpha(image.getchannel("A"))
            image = shape
        save(image, name)

    idle = Image.new("RGBA", (IDLE_COLUMNS * IDLE_SIZE, IDLE_FRAMES // IDLE_COLUMNS * IDLE_SIZE))
    for i in range(IDLE_FRAMES):
        frame = load(f"Sprites/Player_Idle_Anim/0_Citizen_Communication_{i:03}.png")
        idle.paste(frame.resize((IDLE_SIZE, IDLE_SIZE), Image.Resampling.LANCZOS),
                   (i % IDLE_COLUMNS * IDLE_SIZE, i // IDLE_COLUMNS * IDLE_SIZE))
    save(idle, "ui-player-idle")
    for result in saves:
        result.result()  # raises if a file could not be written

    lines = ",\n".join(f"  {json.dumps(k)}: {json.dumps(v)}" for k, v in sorted(sizes.items()))
    MANIFEST.write_text("{\n" + lines + "\n}\n")


def process_audio():
    ffmpeg = os.environ.get("FFMPEG") or shutil.which("ffmpeg")
    if not ffmpeg:
        sys.exit("error: ffmpeg not found. Install it or set FFMPEG=/path/to/ffmpeg")
    AUDIO_OUT.mkdir(parents=True, exist_ok=True)

    def convert(item):
        name, source = item
        subprocess.run(
            [ffmpeg, "-v", "error", "-y", "-i", ASSETS / "Sounds" / source, "-vn", "-map_metadata", "-1",
             "-fflags", "+bitexact", "-c:a", "libmp3lame", "-b:a", "80k" if name == "music" else "96k",
             AUDIO_OUT / f"{name}.mp3"], check=True)

    with ThreadPoolExecutor(4) as pool:
        list(pool.map(convert, SOUNDS.items()))


def report(folder):
    files = list(folder.iterdir())
    print(f"{folder.relative_to(ROOT)}: {len(files)} files, {sum(f.stat().st_size for f in files) / 1e6:.2f} MB")


if __name__ == "__main__":
    what = sys.argv[1:] or ["images", "audio"]
    if set(what) - {"images", "audio"}:
        sys.exit(__doc__)
    if "images" in what:
        process_images()
        report(SPRITES_OUT)
    if "audio" in what:
        process_audio()
        report(AUDIO_OUT)
