# Maze Rush: Game Mechanics

Source: the C# scripts and the values saved in the `Level 1`–`Level 6` scenes. Sections 1–7 describe the original and were confirmed by the user on 2026-12-30. Section 8 lists where the web version differs.
Units: 1 tile = 1 Unity unit. Speeds are calculated from the physics settings (impulse per 0.02 s step, drag 21).

## 1. Core loop

Single-player, top-down 2D maze. **Win a level by destroying every monster factory and then killing every remaining monster.** One hit kills the player. There are no lives, health, score, timer or saved progress.

Main Menu → Level 1 → … → Level 6. Every level start (including a retry) shows an instructions screen first.
- **Victory:** Next Level / Play Again / Main Menu. Level 6 shows a closing message and has no Next Level.
- **Defeat:** Play Again (same level) / Main Menu.
- **Pause (Esc):** Resume / Main Menu.

The camera shows about 17.8 × 10 tiles, follows the player smoothly and stops at the map edge. There is no minimap.

## 2. Controls

| Input | Action |
|---|---|
| WASD / arrows | Move (about 7.1 tiles/s; diagonal is faster, about 10) |
| Mouse wheel | Change the selected hotbar slot (5 slots, wraps, starts on slot 3) |
| Left click | Use the selected item |
| Right click | Drop the selected item on the current tile |
| Esc | Close instructions / pause / resume |

In the web version only WASD moves; the arrow keys work the hotbar (`←` `→` select, `↓` use, `↑` drop).

Guns fire in the direction the player last moved, **not** at the mouse.

## 3. Items

Walking over an item picks it up if a slot is free. A dropped item can be picked up again after stepping off it. Dropped guns keep their remaining shots.

| Item | Kills | How it works |
|---|---|---|
| Bomb | Factories, any monster, **and the player** | Placed on the player's tile, explodes after 1.5 s. Blast radius is about 1.25 tiles (my least certain number), goes through walls, does not break walls. One bomb destroys a factory. |
| Banana Skin | Rhino | Trap. The rhino slides on in its chase direction and dies when it hits a wall. It can still kill the player while sliding. |
| Blade | Wild Sniffer, Raptorbot | Spinning trap, kills on contact |
| Spell | Undead | Trap, kills on contact |
| Gun | Goblin | 3 shots; bullet about 11.9 tiles/s (9.5 in Levels 3 and 4) |
| Laser Gun | Spook | 3 shots, same speeds; the beam is stopped by walls |

- Traps stay until the right monster steps on them, are used up by one kill, never hurt the player and cannot be picked up again.
- The player's shots stop at walls, factories, teleporters and any monster. The wrong monster takes no damage.
- **Supply:** items appear on random free tiles anywhere in the maze. The game keeps (in inventory + on the ground, including placed traps) at least one bomb per remaining factory and one matching weapon per living monster. The player cannot permanently run out while a target exists (exception: quirk 1).

## 4. Factories

- Occupy 3 × 2 tiles and block movement.
- Each monster type has a cap on living monsters: **2, or 3 for Undead**. The cap is **shared across the whole level**: two Rhino factories still give 2 rhinos in total, not 4.
- While a factory of that type stands, a killed monster is replaced immediately, at a random free tile near the factory (16 × 14 area for Rhino, 10 × 8 for others). So killing monsters before their factory gives no lasting progress.
- Monsters never spawn in a fixed zone around the player's *starting* point: 16 × 16 in Level 1, 12 × 20 in Levels 2–3, 12 × 15 in Level 4 (see 8.14), 5 × 3 in Levels 5–6. Near a map edge the zone shifts inward instead of shrinking; see the maps in `plan.md` section 10.

## 5. Monsters

**Shared behaviour**
- **Wander:** walk to random tiles in a 10 × 12 area, about 1 tile/s.
- **Chase:** starts when the player is inside the detection box *and* visible. Follows the shortest 4-direction path at about 4.8 tiles/s (the player is 1.5× faster).
- After losing sight, it keeps chasing for 2 s, but gives up at once if the player leaves the box. It then wanders around where it stopped.
- Touching any monster kills the player. Monsters do not use teleporters.

| Monster | First seen | Detection box (w × h) | Needs line of sight | Special | Weakness |
|---|---|---|---|---|---|
| Rhino | L1 | 17 × 10 (whole screen) | Yes | Longest range | Banana Skin |
| Wild Sniffer | L2 | 8 × 7 | **No** (smells through walls) | Still has to walk around walls | Blade |
| Goblin | L3 | 10 × 8 | Yes | Throws axes at the player's current position, one in flight at a time. An axe kills, flies straight, passes through other monsters and stops at walls. Speed about 3.6 tiles/s in L3–L4, 6 in L5–L6. | Gun |
| Spook | L4 | 8 × 7 | **No** | Moves through walls and factories | Laser Gun |
| Raptorbot | L5 | 10 × 8 | Yes | **All** teleporters are off while it is chasing | Blade |
| Undead | L6 | 8 × 7 | Yes | While it chases, vision shrinks over about 3 s to a circle of about 3 tiles radius around the player, then grows back | Spell |

## 6. Teleporters (Levels 4–6)

Two-way pairs, player only. Stepping on one moves the player to its partner after 0.1 s, with controls locked for about 0.2 s. The player must step off and back on to return.

## 7. Levels

Positions are tile coordinates (x right, y up; the map centre is about 0,0). All floor tiles are reachable in every level. Mazes are fixed; items and monster spawns are random.

| Level | Map | Player start | Factories | Living monsters (cap) | Teleporters |
|---|---|---|---|---|---|
| 1 | 42 × 24 | (-4.5, -9.5) bottom middle | Rhino (-16.5, 6), Rhino (14.5, -7) | 2 | – |
| 2 | 40 × 22 | (-2.5, -8.5) bottom middle | Rhino (-1.5, 0), Sniffer (14.5, -3), Sniffer (-8.5, 6) | 4 | – |
| 3 | 40 × 22 | (-2.5, -8.5) bottom middle | Rhino (-11.5, -9), Goblin (-8.5, 6), Goblin (14.5, -3), Sniffer (11.5, 6) | 6 | – |
| 4 | 42 × 24 | (-1.5, -9.5) bottom middle | Spook (-13.5, 5), Spook (13.5, 5), Rhino (-12.5, -5), Goblin (13.5, -5), Sniffer (-0.5, 4) | 8 | (18.5, 9.5) ↔ (-8.5, -8.5) |
| 5 | 72 × 40 | (-32.5, -14.5) bottom left | Raptorbot (-15.5, 2), Spook (28.5, -18), Rhino (8.5, -18), Goblin (-33.5, 18), Sniffer (27.5, 15) | 10 | (1.5, 8.5) ↔ (-14.5, -16.5) |
| 6 | 72 × 40 | (31.5, -17.5) bottom right | Undead (-30.5, -4), Rhino (-33.5, 18), Raptorbot (-3.5, -18), Spook (32.5, 18), Goblin (-2.5, 18), Sniffer (-5.5, 2) | 13 | (-28.5, 0.5) ↔ (14.5, 8.5) and (0.5, -8.5) ↔ (24.5, -13.5) |

- **L1:** learn bombs, traps and factories against rhinos.
- **L2:** adds an enemy that hiding does not stop.
- **L3:** almost the same maze as L2; adds ranged enemies and the gun.
- **L4:** adds enemies that ignore walls, plus teleporters as an escape.
- **L5:** a map about 3× larger, with an enemy that switches off that escape.
- **L6:** every monster type, plus restricted vision.

## 8. Quirks in the original, and what the web version does

| # | What the original code does | Decision |
|---|---|---|
| 1 | A rhino that steps on a banana **before ever chasing** has no slide direction. It freezes, alive, and with no bombs left the level can become unwinnable. | Fix: slide in its walking direction |
| 2 | A sliding rhino that hits a factory gets stuck instead of dying | Fix: dies there too |
| 3 | Pausing does not stop the bomb timer, chase timer or physics | Fix: real pause |
| 4 | The vision circle shrinks per frame, so its speed depends on frame rate | Fix: time-based, about 3 s |
| 5 | Factory "strength" and "monsters spawned on destruction" have no effect; one bomb destroys any factory | Keep: one bomb, nothing spawned |
| 6 | Items on the floor and teleporters block a monster's line of sight | Change: items never block it; teleporters still do |
| 7 | Sniffer and Raptorbot share the blade supply: up to 2 blades exist at once in L5–L6, and a used blade is replaced immediately | Keep: the player never runs short |
| 8 | The bomb has a sound but no explosion visual | Added: a short flash over the 3 × 3 tiles it hits |
| 9 | Dying in the same moment the last monster dies counts as a win | Keep |
| 10 | All teleporters are off while a Raptorbot chases (including the 2 s after losing sight) and come back on when it stops or dies. The L5 text says only "in its vicinity". | Keep: whole map |
| 11 | One Level 4 Spook factory (left side) has the other one's tile area copied in, so monsters and items can spawn under it | Fix: it blocks its own tiles |
| 12 | Detection boxes with an even size are off-centre by half a tile | Change: odd × odd, monster on the centre tile, rounded up. Rhino 17 × 11; Wild Sniffer, Spook, Undead 9 × 7; Goblin, Raptorbot 11 × 9 |
| 13 | The dark hotbar border disappears on the black screen while an Undead limits vision | Change: border turns white during that time |
| 14 | The Level 4 Wild Sniffer factory never produces a monster: every tile it could use lies inside the player's safe zone | Fix: the safe zone starts right below that factory (12 × 15 instead of 12 × 20) |
| 15 | A replacement monster can appear on top of the player and kill them at once | Fix: new monsters appear at least 5 tiles away; if no such tile is free, the factory waits |

## 9. Scope

Each player runs their own single-player game. Keyboard and mouse only for now.
