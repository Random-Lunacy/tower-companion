# Tower Companion

**An unofficial companion for the 1981 Dark Tower board game, for when the electronic tower has failed.**

A web app (PWA, TypeScript) that stands in for the electronic tower of Milton Bradley's 1981 *Dark Tower* board game, so a physical copy can still be played when the original tower hardware no longer works.

It works by emulating the tower's TMS1400 microcontroller running the original ROM, with an on-screen keypad, LED digits, lamps, drum and sound. The roadmap, including longer-term ideas, is in [docs/PLAN.md](docs/PLAN.md); how it works is in [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md).

## Features
- **Emulator:** the TMS1400 core runs the original ROM, with the keypad, two multiplexed LED digits, three lamps, the speaker and the rotating drum modelled around it.
- **Browser UI:** the tower's drum window, LED digits, lamps and 12-button keypad (touch, mouse and keyboard). The ROM you supply is checked by SHA-256 and kept only in your browser. Pause, and automatic saved games that resume where you left off.
- **Sound:** the tower's beeps and tunes are synthesized from the ROM's own speaker output (an AudioWorklet square wave), with a synthesized drum motor sound, a mute button and volume slider, and a ♪ cue that lights whenever sound plays, even when muted. The emulated clock (425 kHz) is calibrated against the original tower's start-up tune.
- **Drum effects:** the drum's spinning animation, motor sound and the wait for it to turn can be switched off with **Drum effects**; the picture then changes straight away.
- **Your own artwork:** the drum pictures are optional. Add images from your own copy of the game, or use the generated placeholders (see [docs/ART.md](docs/ART.md)).
- **Installable and offline:** a web manifest, original icons and a service worker that caches the app itself, so it can be installed on a phone or desktop and opened without a network. Updates wait for you to press Reload, so a new version never swaps out under a game in progress. The ROM, your artwork and saved games live in your browser's IndexedDB; the service worker never fetches or caches them.

**Not included:** a rules engine that works without the ROM, and the hardware replacement idea (see the roadmap).

## Playing the game
Tower Companion replaces only the electronic tower. To play you also need:

- **A physical copy of the game's board and pieces.** The board, the pieces and the movement around the realm all stay on the table; the app does not track them.
- **The rule book.** It has both the gameplay instructions and the instructions for operating the tower. This project does not include the rules, so keep the rule book beside you.
- **Your own tower ROM**, loaded once in the app. It is the 4096-byte `darktower.bin` dump of the tower's chip; [assets/SOURCES.md](assets/SOURCES.md) says where the one used to develop this project comes from. Without it the app can't run the tower.

Set the phone or tablet down beside the board and use it exactly as you would the tower: the same twelve buttons, the same two-digit display, the same three lamps and drum window, the same sounds. Press a key at the flashing `--` to power it on; after the start-up lamp check the tower asks for the level (`L1`) and the number of players (`P1`), as the rule book describes. From then on, follow the rule book.

Handy when playing at the table:
- **Pause** (or **Esc**) freezes the tower, for example when a turn is interrupted. Your game is also saved automatically, so you can close the app, or let the phone sleep, and carry on later.
- **Drum effects** switches off the drum's spinning animation, motor sound and wait if you would rather not have them; the picture then changes straight away.
- Keyboard shortcuts are listed under [Using the app](#using-the-app) if you play on a laptop.
- A real tower makes its beeps and tunes from a small speaker; use **Mute** or the volume slider to suit the room.

## Running the app
The app is hosted at **https://random-lunacy.github.io/tower-companion/**: open it, add your own ROM (see below), and install it to your home screen if you like. The hosted copy contains no Hasbro material; the ROM and any artwork you add stay in your browser. You can also run it yourself, as follows.

**Prerequisites:** Node.js 22.18 or newer (the helper scripts in `tools/` are TypeScript files run directly with `node`, which relies on built-in type stripping; developed on Node 26) and npm.

```sh
npm install
npm run build && npm run preview     # serves the built app at http://localhost:4173
```
`npm run dev` starts a development server instead (see [Development](#development)); use the preview server to try installing the app or using it offline.

### Using the app
1. Open the URL and choose your `darktower.bin` (checked by SHA-256, kept only in this browser's IndexedDB).
2. Press a key at the flashing `--` to start. The drum window shows the symbol for the lit lamp (a generated placeholder until you add your own artwork, see [docs/ART.md](docs/ART.md)); the lamps and LEDs behave like the real tower. Sound starts after your first click or key press (browsers require it).
3. Keyboard shortcuts: **Y** Yes/Buy, **N** No/End, **R** Repeat, **H** Haggle, **B** Bazaar, **C** Clear, **T** Tomb/Ruin, **M** Move, **S** Sanctuary/Citadel, **D** Dark Tower, **F** Frontier, **I** Inventory, **Esc** pause. Buttons also work by touch. Mute, volume and **Drum effects** are at the top and are remembered.
4. The game is saved automatically (every few seconds, on pause, and when the tab is hidden) and resumed on the next visit. **Power cycle** starts over; **Change ROM** forgets the ROM and the save; **Artwork** lets you add your own drum images.

### Installing and using it offline
Service workers and installing work on `localhost` and on any HTTPS address, not on plain `http://` LAN addresses. In Chrome or Edge, open the preview server's page and use the install button in the address bar; the app then opens in its own window and works without a network. When a new build is available, an "A new version is available" banner appears and **Reload** switches to it.

To install on a phone from a copy you run yourself you need HTTPS. A private tunnel to your own machine works, for example [Tailscale Serve](https://tailscale.com/kb/1242/tailscale-serve) (`tailscale serve --bg 4173`), which gives an `https://<machine>.<tailnet>.ts.net` address reachable only from your own devices. The build uses relative URLs, so it also works from a sub-folder on any static host.

### Browser support
Needs a current browser with AudioWorklet, IndexedDB and service workers. It was developed and hand-tested in Microsoft Edge on Windows; other Chromium browsers should behave the same, while Firefox and Safari have not been tested.

## Development

### Tests
```sh
npm test                        # run the whole suite once (vitest)
npx vitest                      # watch mode
npx vitest run test/cpu.ops.test.ts   # a single file
npx tsc                         # type-check only (no output files)
```
The ROM is Hasbro's and is **not** part of this repository (nor is anything generated from it). The tests that run it need your own copy at `roms/darktower.bin` (git-ignored); verify it with:

```sh
cp /path/to/darktower.bin roms/darktower.bin
node tools/checksum.ts          # prints the SHA-256, and OK if it matches the known-good dump
```
Without the ROM, the ROM-dependent tests are skipped and the rest still run. The expected SHA-256 and the sources of everything are in [assets/SOURCES.md](assets/SOURCES.md).

### Headless harness
Boot the ROM and drive it from the command line (needs `roms/darktower.bin`):
```sh
node tools/cli.ts "until -- 3000" "tap yes" "until L1 30000" "run 300" "tap no" "until L2" "state"
```
Commands: `run <ms>`, `tap <key> [holdMs]`, `press|release <key>`, `until <display text> [maxMs]` (the ROM needs about 300 ms after a prompt appears before it scans keys, so `run 300` before tapping), `ram <0-7>` (dump one of the eight RAM files), `state`. Keys: yes haggle tomb darktower repeat bazaar move frontier no clear sanctuary inventory. Add `--seed N` for random power-on RAM.

### Optional: check the CPU against a disassembly listing
Some tests compare the emulator against an assembler listing of the ROM (`darktower.lst`, for example from the community Dark-Tower disassembly). The listing is a disassembly of Hasbro's code, so the map generated from it (`test/fixtures/rom-map.json`) is git-ignored and those tests skip when it is missing. To generate it locally:

```sh
node tools/gen-rom-map.ts /path/to/Dark-Tower/darktower.lst
```
The path defaults to `~/repos/Dark-Tower/darktower.lst`. Everything else (including the ROM boot, the scenario and the sound calibration tests) needs only `roms/darktower.bin`.

### Layout
- `src/cpu` TMS1400 core · `src/machine` peripherals · `src/audio` sound synthesis · `src/ui` browser UI (vanilla TypeScript, no framework) · `src/pwa` service worker template
- `test` unit, ROM scenario and trace tests (`test/helpers/rig.ts` is the ROM test rig) · `tools` helper scripts (including `gen-icons.ts`, which draws the app icons) · `public` manifest, icons and install screenshots · `assets` provenance notes (no third-party files) · `roms` local ROM (git-ignored) · `docs` roadmap, design notes and the artwork spec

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
