# Maze Rush Web: Conversion Plan

Rules and level facts live in `game-mechanics.md`; this file covers how to build it.

## 1. Approach

**Rewrite the game in TypeScript, reusing the original art, sounds and level data.** Ship it as a static website: no server, no accounts, each player runs their own game.

| Option | Verdict |
|---|---|
| **TypeScript + Phaser 4 + Vite** | **Chosen.** Small download, easy to fix and test, builds to plain files that Vercel serves directly. The game logic is only about 2.8k lines, so a rewrite is cheap. |
| Unity WebGL export | Rejected. Needs the Unity 2021.3 editor (not installed here), a much larger download, and the known bugs would still have to be fixed in C#. |

Already tested: a script rebuilt full images of all 6 levels (walls, floor, factories, teleporters, player) from the scene files, so no level needs redrawing by hand.

## 2. What to reuse

| Original | Use in web version |
|---|---|
| `Scenes/Level 1–6.unity` | **Extract by script to JSON:** wall and floor tiles, factories and their settings, teleporter pairs, player start and safe zone |
| `Assets/Scripts/` | **Port the rules, not the code.** Reference for behaviour and constants |
| Sprites: player (3), monsters (6), factories (6), items (6), placed items (4), projectiles (3), teleporters (3), hotbar, `main_menu_bg.png`, `bg2.jpg` | **Reuse**, shrunk to display size. Many are 500–1000 px wide for a one-tile object |
| Tiles: `LeafyWalls`, `Tile`, `Decor_Tile_A_05/06/09`, `Ground_Tile_02_A` | **Reuse.** These 6 images draw every level. `Tile.png` is a sprite sheet: only its `Tile_44` square is used, on the Level 2 floor |
| Sounds: the 22 clips the levels use (11.2 MB) | **Reuse**, WAV converted to MP3 |
| Player idle animation (30 frames, 10 per second) | **Reuse** as one sprite sheet; it plays on the main menu |
| On-screen text (buttons, Level 6 ending) | **Reuse**, with typos fixed |
| Level instructions | **Rewritten** (user request) in `src/data/instructions.ts`: goal and keys, a card for everything new, and tips. The list of weapons for monsters met earlier is built from the level data |
| Button shake (±1.8°) and grow (1–1.3×) animations, 1 s loops | **Recreate** in code |

## 3. What not to reuse

- `Library/`, `Logs/`, `obj/`, `_packages/`, `UserSettings/`, project files: editor output.
- `Assets/Prefabs/`: not linked to the scenes. The scenes hold the real values.
- Scenes `All`, `End`, `Temp`, `Temp2`: not in the build.
- `TextMesh Pro/`: replaced by Liberation Sans (the same typeface, free to use) as a web font.
- Unity physics, Cinemachine, tilemap and UI systems: replaced (section 4).
- Unused sounds (`death_player*`, `witch.wav`, `wild_sniffer.mp3`, `opener 1.wav`) and `defeat 1.wav` (identical to `defeat.wav`).
- Dead settings: factory `strength` and `monstersSpawnedOnDestruction`.

`MazeRush-org/` stays on this machine and is git-ignored. Only processed assets go into the repo.

## 4. Architecture

```
tools/        export-levels.py, process-assets.py   (run by hand, output is committed)
public/       sprites, audio
src/data/     level1–6.json, monsters.ts, items.ts   (all tuning values)
src/sim/      pure game logic, no Phaser: world, player, monsters, factories,
              items, projectiles, teleporters, pathfinding, line of sight
src/scenes/   Boot, MainMenu, Game, HUD, Overlay (instructions/pause/win/lose)
tests/        unit tests for src/sim
vercel.json   security and cache headers
```

**Main idea: keep the rules separate from the drawing.** `src/sim` advances the game in fixed 0.02 s steps (as Unity did) and emits events such as "bomb exploded" or "monster died". Phaser only draws, plays sounds and reads input. This gives:
- the same speed on every screen refresh rate;
- a real pause (stop stepping);
- rules that can be tested without a browser, using a seeded random generator.

**Physics:** a small custom module instead of a physics engine, since the game only needs boxes and circles against a grid.
- Each step: `v = (v + impulse) / 1.42`, then `position += v × 0.02`. This reproduces Unity's drag of 21.

| Constant | Value |
|---|---|
| Player impulse | 3 per axis |
| Monster impulse | chase 2; wander 1 × distance to next tile |
| Bullet and laser impulse | 5 (4 in L3–L4) |
| Axe impulse | bullet − 2.5 |
| Player box | 0.89 tile |
| Monster body | circle, radius 0.44, plus a 0.89 tile contact box |
| Blast radius | 1.25 tiles, tune by playing |
| Item pickup radius | 0.3 tile, tune by playing |

**Display:** 1920 × 1080 canvas scaled to fit the window, always 17.8 × 10 tiles visible so nobody gains an advantage from screen size.

## 5. Behaviour changes from the original

Everything else follows `game-mechanics.md` sections 1–7.

| Quirk | Web version |
|---|---|
| 8.1, 8.2 Rhino | Slides in its walking direction if it was not chasing; dies on walls **and** factories |
| 8.3 Pause | Freezes everything, including bomb and chase timers |
| 8.4 Vision circle | Shrinks and grows over about 3 s at any frame rate |
| 8.6 Line of sight | Blocked by walls, factories and teleporters. **Not** by items, placed traps or projectiles |
| 8.10 Raptorbot | All teleporters are off while at least one Raptorbot is chasing (including the 2 s after losing sight), and back on when none is |
| Detection boxes | Always odd × odd with the monster on the centre tile. Even sizes are rounded up: Rhino 17 × 11, Wild Sniffer / Spook / Undead 9 × 7, Goblin / Raptorbot 11 × 9 |
| Hotbar border | The border image is dark, so it is exported as a white shape and coloured in code: dark normally, white whenever the vision circle is smaller than the full screen, so it stays readable on black |
| Counter (new, user request) | Bar at the top: factories left in total, living monsters per type. The factory pictures look too similar when small to count them per type |
| Factory hints (new, user request) | Round signs with a tip point to every factory out of sight, in a straight line, not along the maze. The nearest is larger and golden. They stay visible while an Undead limits vision |
| Main menu | No Exit button, because a website cannot close its own tab |
| Chase sounds | One per monster type, however many are chasing. It fades out when they give up or die |
| Pausing | Music and sounds continue where they stopped, instead of starting over |
| 8.8 Bomb | A short flash shows the 3 × 3 tiles it hits; if it decides the game, the end screen waits for it |
| 8.11 Level 4 Spook factory | Blocks the tiles it really stands on |
| 8.14 Level 4 safe zone | Starts right below the Wild Sniffer factory, so that factory works |
| 8.15 New monsters | Appear at least 5 tiles away from the player |
| 8.5, 8.7, 8.9 | Unchanged |

Needed because it runs in a browser:
- Right-click menu and page scrolling are disabled over the game.
- The game pauses itself when the tab loses focus.
- Sound starts after the first click (browser rule).
- The arrow keys work the hotbar instead of moving the player, as the user asked: `←` `→` select, `↓` uses, `↑` drops. Only WASD moves.
- Extra keys: `1`–`5` select a slot (trackpads have no wheel) and `P` also pauses (Esc leaves full screen).

## 6. Build steps

Each step ends in something checkable and is made of several small commits.

**Status (2026-12-31): steps 1 to 6 are done, step 7 is next.** For testing, `?level=4` in the address starts at that level. Images and sounds total 2.7 MB. Rebuild the data with `tools/export-levels.py` and `tools/process-assets.py`; both need the original project folder.

| # | Step | Done when |
|---|---|---|
| 1 ✅ | **Setup:** git, Vite, TypeScript, Phaser, test runner, `.gitignore` | An empty scene runs and builds |
| 2 ✅ | **Extraction:** level JSON, resized sprites, converted audio | Wall, floor and factory counts match the scenes; assets total under 5 MB |
| 3 ✅ | **Level 1:** movement, camera, items, hotbar, bomb, factory, Rhino, win/lose, instructions | **Working prototype:** Level 1 playable start to finish. |
| 4 ✅ | **Levels 2–3:** Wild Sniffer, Goblin, guns, axes | Both levels can be won |
| 5 ✅ | **Levels 4–6:** Spook, teleporters, Raptorbot, Undead, vision circle | All six levels can be won |
| 6 ✅ | **Menus and sound:** main menu, pause, victory, defeat, all sounds, animations | Matches the original flow |
| 7 | **Release check:** Chrome, Firefox, Edge, Safari; 60 fps in Level 6; user play-through | You approve the feel |
| 8 | **Publish:** GitHub repo, Vercel import | Public link works |

**Tests** cover the rules most likely to break: shared monster cap, item supply, each weapon against each monster, line of sight, pathfinding, rhino slide, teleporter switching, pause, win condition.

**Subagents:** mechanical work (extraction, assets, menus) can go to a smaller model at low effort. The simulation core and monster behaviour stay with the main model. All output is reviewed before it is accepted.

## 7. Hosting and safety

- Static files only: no backend, database, login, cookies or secrets, so there is very little to attack.
- `vercel.json` sets a strict Content-Security-Policy, `nosniff` and a frame policy. Everything loads from our own domain.
- Dependencies are locked and checked with `npm audit`.
- Vercel Hobby allows 100 GB of transfer a month: about 20,000 first visits at 5 MB each. Repeat visits use the browser cache.
- Vercel Hobby is for **non-commercial** use only: no ads or payments on that plan.
- All commits use `arkanil.paul.work@gmail.com` as the only author, with no co-author lines.

## 8. Publishing

- **Repo:** public, under the GitHub account `Zandacrus`.
- **Assets:** some of the original art and sounds belong to other people. The user decided (2026-12-30) to publish everything with a thank-you in `README.md`, for prototyping only, and to replace them once the game is in a very good state. New files only need to keep the same names in `public/sprites` and `public/audio`. The thank-you is also on the main menu (`THANKS` in `src/data/instructions.ts`).

## 9. Later, not in this plan

Touch controls, saved progress, new levels, multiplayer.

## 10. Reference pictures (confirmed by the user)

Drawn by script from the original scene data and art. They are illustrations, not screenshots of a running game.

### A. Bomb blast
Confirmed. A bomb hits its own tile and the 8 around it, through walls. Two tiles away is safe.

![Bomb blast](docs/images/bomb.jpg)

### B. Monster detection areas
Confirmed, with odd × odd sizes centred on the monster. The player is noticed inside the red box, if the monster can also see or sense them. Each square is one tile.

![Detection areas](docs/images/detection.jpg)

### C. Game screen
Confirmed. Positions and sizes come from the original scene.

![Game screen](docs/images/screen.jpg)

### D. Undead vision circle
Confirmed, with a white hotbar border while vision is restricted.

![Vision circle](docs/images/vision.jpg)

### E. Level maps
Confirmed. Blue area: monsters never spawn here, but they can walk in. Teleporters with the same letter are linked.

**Level 1**
![Level 1](docs/images/level-1.jpg)

**Level 2**
![Level 2](docs/images/level-2.jpg)

**Level 3**
![Level 3](docs/images/level-3.jpg)

**Level 4**
![Level 4](docs/images/level-4.jpg)

**Level 5**
![Level 5](docs/images/level-5.jpg)

**Level 6**
![Level 6](docs/images/level-6.jpg)
