#!/usr/bin/env python3
"""Export the original Unity level scenes to src/data/levels/level-N.json.

    python3 tools/export-levels.py

Output coordinates are in tiles, with (0, 0) at the top left and y pointing down.
Unity's y axis points up, so every position is flipped here, once.
The script stops if the scenes contain something the web version does not expect.
"""
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "MazeRush-org" / "Assets"
OUT = ROOT / "src" / "data" / "levels"

TILEMAP, SPRITE, SCRIPT, TRANSFORM = 1839735485, 212, 114, 4

FLOOR_TILES = {
    "Decor_Tile_A_05": "wood",
    "Decor_Tile_A_06": "wood-edge",
    "Decor_Tile_A_09": "wood-plank",
    "Ground_Tile_02_A": "sand",
    "Tile": "dirt",
}
MONSTERS = {
    "Rhino": "rhino",
    "WildSniffer": "wildSniffer",
    "Goblin": "goblin",
    "Spook": "spook",
    "Raptorbot": "raptorbot",
    "Undead": "undead",
}
TELEPORTERS = {"Artifact": "blue", "Dot_A": "red", "Dot_B": "indigo"}
FACTORY_W, FACTORY_H = 3, 2
DEFAULT_SAFE_AREA = (12, 20)  # PlayerController.Awake uses this when the scene says 0

# In the original Level 4 this zone covers every tile the Wild Sniffer factory can use, so it never
# produces a monster. Here the zone starts right below that factory (rows from the top of the map).
SAFE_ZONE_TOP = {4: 9}

# Factory settings that must be the same everywhere; the web version keeps them in monsters.ts.
SHARED_SETTINGS = [
    "existingMonstersLimit", "monsterHorizontalRunningSpeed", "monsterVerticalRunningSpeed",
    "randommonsterHorizontalRunningSpeed", "randommonsterVerticalRunningSpeed",
    "monsterBlindAttackTiming", "attackingRangeWidth", "attackingRangeHeight",
]


def fail(message):
    sys.exit(f"error: {message}")


def load_guids():
    guids = {}
    for meta in ASSETS.rglob("*.meta"):
        match = re.search(r"^guid: (\w+)", meta.read_text(errors="ignore"), re.M)
        if match:
            guids[match[1]] = meta.with_suffix("")
    return guids


def field(body, name):
    match = re.search(rf"^\s+{re.escape(name)}: ?(.*)$", body, re.M)
    return match[1] if match else None


def vector(body, name):
    return [float(n) for n in re.findall(r"\w: (-?[\d.e+-]+)", field(body, name) or "")]


class Scene:
    def __init__(self, path, guids):
        self.guids = guids
        self.names, self.parts = {}, {}
        text = path.read_text()
        for match in re.finditer(r"^--- !u!(\d+) &(-?\d+).*\n((?:(?!--- ).*\n?)*)", text, re.M):
            kind, file_id, body = int(match[1]), match[2], match[3]
            if kind == 1:
                self.names[file_id] = field(body, "m_Name").strip("' ")
            owner = re.search(r"^  m_GameObject: \{fileID: (-?\d+)", body, re.M)
            if owner:
                self.parts.setdefault(owner[1], []).append((kind, body))

    def asset(self, body, name):
        match = re.search(r"guid: (\w+)", field(body, name) or "")
        return self.guids.get(match[1]) if match else None

    def part(self, owner, kind):
        return next((body for k, body in self.parts[owner] if k == kind), None)

    def scripts(self, name):
        """Yield (owner id, body) of every component that uses the given C# script."""
        for owner, parts in self.parts.items():
            for kind, body in parts:
                if kind == SCRIPT:
                    script = self.asset(body, "m_Script")
                    if script and script.name == f"{name}.cs":
                        yield owner, body

    def tilemap(self, name):
        """Return {(x, y): sprite name} for the named tilemap."""
        for owner, parts in self.parts.items():
            for kind, body in parts:
                if kind == TILEMAP and self.names[owner] == name:
                    sprites = re.search(r"m_TileSpriteArray:(.*?)m_TileMatrixArray", body, re.S)[1]
                    guids = re.findall(r"m_Data: \{fileID: -?\d+(?:, guid: (\w+))?", sprites)
                    paths = [self.guids.get(guid) for guid in guids]
                    cells = re.findall(
                        r"- first: \{x: (-?\d+), y: (-?\d+), z: -?\d+\}\s+second:\s+"
                        r"serializedVersion: \d+\s+m_TileIndex: \d+\s+m_TileSpriteIndex: (\d+)", body)
                    return {(int(x), int(y)): paths[int(s)].stem for x, y, s in cells}
        fail(f"tilemap {name} not found")


def centred_area(x, y, width, height, bounds):
    """Same clipping as CoordinateSystem.GetPointCentredArea, in Unity coordinates."""
    min_x, min_y, map_w, map_h = bounds
    left = max(math.floor(x) - width // 2, min_x)
    bottom = max(math.floor(y) - height // 2, min_y)
    return (left, bottom,
            min(map_w - 1 + min_x - left, width), min(map_h - 1 + min_y - bottom, height))


def export(number, guids, shared):
    scene = Scene(ASSETS / "Scenes" / f"Level {number}.unity", guids)
    walls, floor = scene.tilemap("Walls"), scene.tilemap("Floor")
    min_x, min_y = min(x for x, _ in walls), min(y for _, y in walls)
    width = max(x for x, _ in walls) - min_x + 1
    height = max(y for _, y in walls) - min_y + 1
    bounds = (min_x, min_y, width, height)
    if len(floor) != width * height:
        fail(f"level {number}: floor does not cover the map")

    def point(x, y):
        return {"x": round(x - min_x, 3), "y": round(min_y + height - y, 3)}

    def area(rect):
        x, y, w, h = rect
        return {"x": x - min_x, "y": min_y + height - y - h, "w": w, "h": h}

    # Rows run top to bottom, columns left to right.
    rows = [[(min_x + c, min_y + height - 1 - r) for c in range(width)] for r in range(height)]
    floor_names = sorted({FLOOR_TILES[name] for name in floor.values()})

    owner, player = next(scene.scripts("PlayerController"))
    start = vector(scene.part(owner, TRANSFORM), "m_LocalPosition")
    if (field(player, "horizontalSpeed"), field(player, "verticalSpeed")) != ("3", "3"):
        fail(f"level {number}: unexpected player speed")
    safe = [int(n) or default for n, default in zip(vector(player, "playerSafeArea"), DEFAULT_SAFE_AREA)]
    safe_zone = area(centred_area(*start[:2], *safe, bounds))
    if number in SAFE_ZONE_TOP:
        top = SAFE_ZONE_TOP[number]
        safe_zone = {**safe_zone, "y": top, "h": safe_zone["y"] + safe_zone["h"] - top}

    factories = []
    for owner, body in scene.scripts("MonsterFactory"):
        kind = MONSTERS[field(body, "monsterName")]
        settings = {name: field(body, name) for name in SHARED_SETTINGS}
        if shared.setdefault(kind, settings) != settings:
            fail(f"level {number}: {kind} factory settings differ from other levels")
        transform = scene.part(owner, TRANSFORM)
        x, y = vector(transform, "m_LocalPosition")[:2]
        # Taken from the real position: one Level 4 factory has a wrong factoryOccupiedArea.
        left, bottom = round(x - FACTORY_W / 2), round(y - FACTORY_H / 2)
        tiles = {(left + dx, bottom + dy) for dx in range(FACTORY_W) for dy in range(FACTORY_H)}
        if tiles & walls.keys():
            fail(f"level {number}: {kind} factory overlaps a wall")
        spawn = [int(n) for n in vector(body, "monsterSpawnAreaDimensions")]
        factories.append({
            "type": kind,
            **{k: v for k, v in area((left, bottom, FACTORY_W, FACTORY_H)).items() if k in "xy"},
            "sprite": point(x, y),
            "spawnArea": area(centred_area(x, y, *spawn, bounds)),
        })

    ends = {}
    for owner, body in scene.scripts("TeleporterController"):
        other = re.search(r"otherTeleporter: \{fileID: (-?\d+)", body)[1]
        style = TELEPORTERS[scene.asset(scene.part(owner, SPRITE), "m_Sprite").stem]
        ends[owner] = (other, style, point(*vector(scene.part(owner, TRANSFORM), "m_LocalPosition")[:2]))
    teleporters = []
    for owner, (other, style, position) in ends.items():
        if ends[other][0] != owner:
            fail(f"level {number}: teleporter link is not two-way")
        if owner < other:
            teleporters.append({"style": style, "ends": [position, ends[other][2]]})

    return {
        "id": number,
        "width": width,
        "height": height,
        "bulletImpulse": float(field(player, "bulletProjectionSpeed")),
        "start": point(*start[:2]),
        "safeZone": safe_zone,
        "factories": sorted(factories, key=lambda f: (f["type"], f["x"])),
        "teleporters": sorted(teleporters, key=lambda t: t["style"]),
        "walls": ["".join("#" if cell in walls else "." for cell in row) for row in rows],
        "floorTiles": floor_names,
        "floor": ["".join(str(floor_names.index(FLOOR_TILES[floor[cell]])) for cell in row) for row in rows],
    }


def to_json(level):
    """One line per map row and per list item, so changes are readable in git."""
    lines = []
    for key, value in level.items():
        if isinstance(value, list) and value and key != "floorTiles":
            items = ",\n    ".join(json.dumps(item) for item in value)
            lines.append(f'  "{key}": [\n    {items}\n  ]')
        else:
            lines.append(f'  "{key}": {json.dumps(value)}')
    return "{\n" + ",\n".join(lines) + "\n}\n"


def main():
    if not ASSETS.is_dir():
        fail(f"original project not found at {ASSETS}")
    guids, shared = load_guids(), {}
    OUT.mkdir(parents=True, exist_ok=True)
    for number in range(1, 7):
        level = export(number, guids, shared)
        (OUT / f"level-{number}.json").write_text(to_json(level))
        print(f"Level {number}: {level['width']}x{level['height']}, "
              f"{sum(row.count('#') for row in level['walls'])} walls, "
              f"{len(level['factories'])} factories, {len(level['teleporters'])} teleporter pairs")
    print("\nShared monster settings (kept in src/data/monsters.ts):")
    for kind, settings in shared.items():
        print(f"  {kind}: " + ", ".join(settings.values()))


if __name__ == "__main__":
    main()
