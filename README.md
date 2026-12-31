# Maze Rush

A maze action game for the browser: blow up the monster factories, trap the monsters, and don't get caught. It is a web version of an earlier Unity game.

**Work in progress:** all six levels are playable, with a main menu, music and sound.

## Controls

| Key | Action |
|---|---|
| WASD | Move |
| Mouse wheel, `←` `→` or `1`–`5` | Select a slot |
| Left click or `↓` | Use the selected item |
| Right click or `↑` | Drop the selected item |
| `Esc` or `P` | Pause |

The bar at the top counts the factories and monsters that are left. Round signs at the edges of the screen point to factories out of sight; the golden one points to the nearest.

## Run it

Needs Node.js 22.12 or newer.

```
npm install
npm run dev
```

Add `?level=4` to the address to skip the menu and start at that level.

`npm test` runs the tests and `npm run build` creates the website in `dist/`.

## Thanks

Thank you to the artists and sound designers whose work appears in this prototype. Some of the pictures and sounds are not ours. They belong to their respective owners, are used here only for prototyping, and will be replaced with original work. If something here is yours and you would like it credited or removed, please open an issue.
