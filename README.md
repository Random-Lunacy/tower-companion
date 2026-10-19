# Tower Companion

**An unofficial companion for the 1981 Dark Tower board game, for when the electronic tower has failed.**

A web app (PWA, TypeScript) that stands in for the electronic tower of Milton Bradley's 1981 *Dark Tower* board game, so a physical copy can still be played when the original tower hardware no longer works.

Approach: emulate the tower's TMS1400 microcontroller running the original ROM, with on-screen keypad, LED digits, lamps, drum, and sound. A clean-room rules engine (validated against the emulator) and a drop-in microcontroller replacement board for the real tower are later/stretch goals.

See [docs/PLAN.md](docs/PLAN.md) for the full project plan.

## Status
Playable in the browser with your own ROM. What works today:

- **Emulator:** the TMS1400 core runs the original ROM; keypad, two multiplexed LED digits, three lamps and the rotating drum are modelled (milestones M0–M2).
- **Browser UI (M3):** tower view with drum window and symbols, LED digits, lamps and the 12-button keypad (touch, mouse and keyboard); ROM loader (checked by SHA-256, kept in your browser only); pause; automatic saved games. Checked by hand in a desktop browser: boot, level/player selection, Inventory (warriors, food, gold with the right lamps and drum symbols), Power cycle, and several Move turns (nothing happens, lost, Dragon).
- **Sound (M4):** the tower's beeps and tunes are synthesized from the ROM's own speaker output (an AudioWorklet square wave), with a synthesized drum motor sound and a spinning animation while it turns (switch these off with **Drum effects** and the drum no longer animates, makes noise or makes you wait: the picture changes straight away), a mute button and volume slider, and a ♪ cue that lights when sound plays even if muted. The clock rate (425 kHz) was calibrated by matching the ROM's start-of-game tune to the notes transcribed from the original recording, and sounds very close to a physical tower.
- **Installable and offline (M5):** a web manifest, original icons and a service worker that caches the app itself, so it can be installed on a phone or desktop and opened without a network. Updates wait for you to press Reload, so a new version never swaps out under a game in progress. The ROM, your artwork and saved games live in your browser's IndexedDB; the service worker never fetches or caches them.
- **Not yet:** a deployed site, a rules engine without the ROM, and the hardware replacement idea. The manual test checklist from the M3 pull request was completed before merging.

See [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md) for the milestone map.

## Getting started

### Prerequisites
- Node.js 22.18 or newer (the tools in `tools/` are TypeScript files run directly with `node`, which relies on built-in type stripping; developed on Node 26).
- npm.

### Setup
```sh
npm install
```

The ROM is Hasbro's and is **not** part of this repository (nor is anything generated from it). The tests that run it need your own copy of `darktower.bin` (4096 bytes). Put it at `roms/darktower.bin` (git-ignored) and verify it:

```sh
cp /path/to/darktower.bin roms/darktower.bin
node tools/checksum.ts          # prints the SHA-256 and OK if it matches the known-good dump
```

The expected SHA-256 and the sources of all assets are in [assets/SOURCES.md](assets/SOURCES.md). Without the ROM, the ROM-dependent tests are skipped (the other tests still run).

### Test
```sh
npm test                        # run the whole suite once (vitest)
npx vitest                      # watch mode
npx vitest run test/cpu.ops.test.ts   # a single file
npx tsc                         # type-check only (no output files)
```

### Headless harness
Boot the ROM and drive it from the command line (needs `roms/darktower.bin`):
```sh
node tools/cli.ts "until -- 3000" "tap yes" "until L1 30000" "run 300" "tap no" "until L2" "state"
```
Commands: `run <ms>`, `tap <key> [holdMs]`, `press|release <key>`, `until <display text> [maxMs]` (the ROM needs ~300 ms after a prompt appears before it scans keys, so `run 300` before tapping), `ram <file>`, `state`. Keys: yes haggle tomb darktower repeat bazaar move frontier no clear sanctuary inventory. Add `--seed N` for random power-on RAM.

### Run and build
```sh
npm run dev                     # Vite dev server: open the printed URL, then pick your darktower.bin
npm run build                   # type-check, then bundle to dist/
```

### Try the installable build
```sh
npm run build && npm run preview     # serves dist/ at http://localhost:4173
```
Service workers and installing work on `localhost` (and on any HTTPS address), not on plain `http://` LAN addresses. In Chrome or Edge: open the page, check DevTools → Application → Manifest and Service Workers, then use the install button in the address bar. To check offline use, tick "Offline" in DevTools → Network and reload. To test an update, change something, rebuild and reload: a "A new version is available" banner appears.

To try installing on a phone while the project is private you need HTTPS. A private tunnel to your own machine works, for example [Tailscale Serve](https://tailscale.com/kb/1242/tailscale-serve) (`tailscale serve --bg 4173`), which gives an `https://<machine>.<tailnet>.ts.net` address reachable only from your own devices. The build uses relative URLs, so it also works from a sub-folder on any static host.

### Using the app
1. Open the dev server URL and choose your `darktower.bin` (checked by SHA-256, kept only in this browser's IndexedDB).
2. Press a key at the flashing `--` to start. The drum window shows the symbol for the lit lamp (a generated placeholder until you add your own artwork, see [docs/ART.md](docs/ART.md)); the lamps and LEDs behave like the real tower. Sound starts after your first click or key press (browsers require it).
3. Keyboard shortcuts: **Y** Yes/Buy, **N** No/End, **R** Repeat, **H** Haggle, **B** Bazaar, **C** Clear, **T** Tomb/Ruin, **M** Move, **S** Sanctuary/Citadel, **D** Dark Tower, **F** Frontier, **I** Inventory, **Esc** pause. Buttons also work by touch. Mute, volume and **Drum effects** are at the top and are remembered.
4. The game is saved automatically (every few seconds, on pause, and when the tab is hidden) and resumed on the next visit. **Power cycle** starts over; **Change ROM** forgets the ROM and the save; **Artwork** lets you add your own drum images.

### Optional: check the CPU against a disassembly listing
Some tests compare the emulator against an assembler listing of the ROM (`darktower.lst`, for example from the community Dark-Tower disassembly). The listing is a disassembly of Hasbro's code, so the map generated from it (`test/fixtures/rom-map.json`) is git-ignored and those tests skip when it is missing. To generate it locally:

```sh
node tools/gen-rom-map.ts /path/to/Dark-Tower/darktower.lst
```
The path defaults to `~/repos/Dark-Tower/darktower.lst`. Everything else (including the ROM boot, the scenario and the sound calibration tests) needs only `roms/darktower.bin`.

## Layout
- `src/cpu` TMS1400 core · `src/machine` peripherals · `src/ui` browser UI (vanilla TypeScript, no framework) · `src/rules` future rules engine
- `test` unit/trace/scenario tests (`test/helpers/rig.ts` is the ROM test rig) · `tools` helper scripts (including `gen-icons.ts`, which draws the app icons) · `assets` provenance notes (no third-party files) · `roms` local ROM (git-ignored) · `docs` plan and implementation map

## Thanks
This project stands on other people's careful work, and it would not exist without it:

- **[Sean Riddle](http://www.seanriddle.com/tms1400.html)** for his TMS1400 research, the chip pinout and keypad notes, and the ROM dump that started it all.
- **[ratsputin](https://github.com/ratsputin/Dark-Tower)** for the fully commented disassembly of the tower's program, the output PLA and RAM notes, and for working out how the drum, display and keypad are driven. It made the emulator checkable.
- **[Michael Kroll](https://github.com/michaelkroll/DarkTower)** for his Dark Tower rebuild project, whose recordings and MIDI transcriptions of the original sounds let us tune the emulated clock until the tower sounds right.
- **Texas Instruments** for documenting the TMS1000 family so thoroughly.
- Everyone who has kept these towers, and their stories, alive.

Details of what each contributed to this project are in [assets/SOURCES.md](assets/SOURCES.md).

## License and ownership
The original code and documentation in this repository are released under the [MIT License](LICENSE).

*Dark Tower* is a game by Milton Bradley, now owned by Hasbro. **All copyrights and trademarks in the game remain with their holder, Hasbro**: the game's name, rules, tower ROM and its program, artwork, sounds and music. None of that is included here, and the MIT license does not cover or grant any rights in it. You supply your own ROM (and, optionally, images from your own copy of the game). This is an unofficial fan project made as an homage to the game, to let people with a copy whose electronic tower has failed keep playing; it is not affiliated with or endorsed by Hasbro. See [assets/SOURCES.md](assets/SOURCES.md) for exactly what the repository contains, where the things you supply come from, and credits.
