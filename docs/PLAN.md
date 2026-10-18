# Tower Companion — Project Plan

*(The project was started under the working name "Dark Tower Companion"; the folder and internal storage names still use it.)*

## Context
The 1981 Milton Bradley Dark Tower board game depends on an electronic tower (TMS1400 MCU, 12-button keypad, 2 seven-segment LEDs, 3 lamps, speaker, motor-driven 3-ring drum with rotation sensor) that often no longer works. The rest of the game (board, pieces, cards) is fine. Goal: a web app that stands in for the tower so a physical copy can still be played.

Assets already on hand:
- `~/repos/Dark-Tower` — fully commented TMS1400 disassembly (`darktower.asm`, `.lst`, `.sym`), ROM `darktower.bin` (4 KB), RAM-usage spreadsheet, notes (`Dark Tower Info.txt`), pinout + keypad matrix + output PLA (`Dark Tower documentation/`), TMS1000/1400 manuals, Python `bin/dasm.py` / `bin/tasm.py`.
- `~/repos/DarkTower` — drum "screen" art (`images/screens/png|jpg`, 27 frames), 7-seg digit images (`images/digits`), button art, herald/key art, `doc/darktowerrules.pdf`, sounds (`sounds/wav`, `mp3`, `midi`, `midi2csv`: ~23 effects).

Decisions made: **emulator-first, rules engine later; web app / PWA (TypeScript)**.

## Architecture
**Project setup (first action after approval):** create a new folder `~/repos/dark-tower-companion` (separate from `Dark-Tower` and `DarkTower`, which stay read-only sources), `git init` locally with an initial commit containing: README (goals + this plan copied to `docs/PLAN.md`), `.gitignore`, `package.json`/`tsconfig`/Vite scaffold, the empty `src/` and `test/` layout below, and a `docs/` + `assets/SOURCES.md` noting where ROM/art/sound originate. No GitHub remote is created; the user will add it once the initial setup is done. The ROM is not committed by default (see licensing in Phase 6); copy it into a git-ignored `roms/` for local development. Vite + TypeScript, no framework needed beyond a light UI layer (Preact/Svelte optional).

```
src/
  cpu/        tms1400.ts        # core: ROM, RAM 8x16 nibbles, A,X,Y,PA,PB,PC,CA,CB,CL,S,SL,SR(stack), R latch, O latch
              pla.ts            # O-output PLA (A -> segment pattern), from "Dark Tower controller Pinout.txt"
  machine/    darktower.ts      # wires CPU to peripherals (below); step(cycles) / runUntil(time)
              keypad.ts         # K1/K2/K4/K8 x R0/R1/R2 matrix
              display.ts        # O0-O7 + R4 enable -> 2 digits (multiplexed, persistence filter)
              lamps.ts          # R5/R6/R7
              drum.ts           # motor R9, rotation sensor R8, 7 positions x 3 rings
              audio.ts          # R10 square wave -> Web Audio
  ui/         Tower view (drum window, 2 LEDs, 3 lamps, 12 buttons), settings, ROM loader
  rules/      (phase 5) clean-room game engine
test/         cpu unit tests, golden traces, machine scenario tests
tools/        trace compare vs MAME, asset pipeline scripts
```

## Phases

### Phase 0 — Spec extraction (small)
- Pull the exact peripheral behaviour out of existing docs: keypad matrix (R0/R1/R2 columns, K1/K2/K4/K8 rows, R8 sensor shares K8), display multiplex (O7 digit select, O0–O6 segments, R4 enable), R5–R7 lamps, R9 motor, R8 sensor, R10 speaker.
- Read MAME's `hh_tms1k.cpp` `mbdtower` driver for the oscillator/clock (verify from the 43 kΩ/56 pF values in the pinout file), and how it models drum rotation timing. Use as reference only.
- Confirm drum model from `Dark Tower Info.txt` (0/0 drum position, positions 1–7 and the 3 rings) and how `ROTDRUM` in `darktower.asm` uses sensor pulses.

### Phase 1 — TMS1400 core
- Implement all ~60 TMS1000-family opcodes incl. TMS1400 specifics (4K ROM, 6-bit chapter/page buffers, `ldp`/`tpc`, call/return stack of 3, status-latch semantics, branch/call page-buffer rules, TDO/CLO via output PLA, SETR/RSTR/TCY/TCMIY/etc.). Opcode table is already in `Dark Tower documentation/Instructions.txt` plus the TI manuals.
- ROM address order: the PC is an LFSR-style counter (README: "goofy order"); reuse the mapping from `darktower.lst` (Chapter:Page:Offset ↔ absolute) for tests rather than rederiving.
- Tests: per-opcode unit tests; run `darktower.bin` and assert the executed address sequence matches `darktower.lst` for the first N instructions; compare against a MAME debugger trace (`printf "PC=$%03x, A=$%01X, X=$%01X, Y=$%01X, STATUS=%01X"` from `Dark Tower Info.txt`) for a scripted key sequence.

### Phase 2 — Machine + headless harness
- Peripheral wiring per above; drum modelled as a state machine: while motor on, emit sensor pulses on the real mechanical timing so `ROTDRUM` converges on the target position.
- Node CLI harness: feed key presses, dump 7-seg text, lamp state, drum position, R10 edge log. Scenario tests: power-on → intro sequence → select players/level → Move → Frontier/Sanctuary/Bazaar/Tomb encounters; assert expected LED/drum outputs.
- Deterministic RNG: ROM's random value comes from running-timer/key-timing — allow seeding via key-press timing plus a "fixed seed" mode for tests.

### Phase 3 — Browser UI
- Tower view styled after the real unit: drum window showing the current frame from `images/screens/png` (map drum position+ring → image: warrior, food, beast, gold, scout, healer, keys, dragon, sword, pegasus, wizard, bazaar, key missing, victory, brigands, cursed, lost, plague…), 2 LED digits (`images/digits`, or draw 7-seg SVG with phosphor-style persistence), 3 lamps, 12 buttons using `images/buttons`; keyboard shortcuts; haptics on mobile.
- Responsive/touch layout (phone beside the board, tablet landscape). PWA manifest + service worker for offline play; state save/restore (CPU+RAM snapshot) so a game survives closing the app.
- Pause / "turn timer"/ undo-not-supported notice, a built-in rules viewer linking `darktowerrules.pdf`.

### Phase 4 — Audio and fidelity polish
- Primary: synthesize from R10 toggle timestamps → square wave via AudioWorklet (exact original sounds).
- Validation/fallback: compare against the existing `sounds/wav` files (e.g. spectrogram/pitch check using the `midi2csv` note data); wire up `rotate`/`motor` mp3s for drum rotation SFX (the real drum motor noise isn't from the speaker).
- Tune drum rotation animation timing, LED flash rates, lamp behaviour; volume/mute/accessibility options (visual cues for sounds, reduced motion).

### Phase 5 — Rules engine (later, optional)
- Clean-room TypeScript engine of game state and odds derived from the commented asm (RAM map in the spreadsheet; flag bits in `Dark Tower Info.txt`), exposing the same peripheral interface as the emulator.
- Use the emulator as oracle: differential/fuzz tests with identical key sequences and forced RNG values; fix divergences until outputs match. Benefits: no ROM dependency, easier extensions (save games, multiplayer scoring, new variants, accessibility).

### Phase 6 — Release
- Host as static site (GitHub Pages / Netlify). Docs: how to play with a physical copy, install as PWA.
- **ROM/licensing:** the ROM and art/sound are Milton Bradley/Hasbro IP. Default posture: app does not bundle the ROM—user supplies `darktower.bin` (file picker, stored in IndexedDB, checksum-verified); keep repo private or personal-use until licensing is decided. Phase 5 is the route to a ROM-free distributable (art/sound would still need review).

### Phase 7 (stretch) — Drop-in microcontroller replacement for the original tower
Goal: restore a dead physical tower by replacing the TMS1400 (28-pin DIP, pinout in `Dark Tower controller Pinout.txt`) with a modern MCU board that behaves identically at the pins.
- **Approach:** port the Phase 1 core to C/C++ (or MicroPython/CircuitPython for a first pass; the sibling `DarkTower` repo already targets a CircuitPython board) and run the real ROM on an RP2040 (Pi Pico) or ESP32; Arduino-class AVR is likely too small/slow. A Pi Zero is overkill but workable. Keep the core pure/portable so the TS and C versions share the same test vectors (traces from Phases 1–2). The Phase 5 rules engine is an alternative payload if the ROM can't be used.
- **Pin mapping:** 4 K inputs (K1/K2/K4/K8) read with pull-downs; 11 R outputs (keypad columns R0–R2, 75494 enable R4, lamps R5–R7, sensor R8, motor R9, speaker R10); 8 O outputs (segments + digit select). Emulated chip must scan R0–R2 and sample K lines in step with the original timing; R8 sensor shares the K8 line.
- **Electrical:** original runs from a 9 V battery with Vdd/Vss reversed (Vdd = battery negative) and PMOS-style drive; measure real levels with a scope/multimeter before wiring. Add level shifters/protection and a regulator (9 V → 3.3 V); drive the existing 75494 driver, lamps, motor and speaker through their original circuitry rather than from GPIO.
- **Form factor:** small PCB with a 28-pin DIP header/socket plug that fits the original footprint (check whether the original chip is socketed or soldered; the tower may need desoldering). Design in KiCad; include a ROM/flash update path and a USB port for debug.
- **Validation:** bench-test against the Phase 2 harness with a logic analyzer (compare O/R waveforms to MAME or to the working-tower capture, if one is available), then in-tower: boot, keypad, display, lamps, drum rotation (sensor timing is the main risk), sound pitch.
- **Open question:** access to a known-good tower to capture reference pin traces would greatly de-risk this phase.

## Risks / open items
- Subtle CPU details (page/chapter buffer semantics, status latch, stack behaviour) — mitigate with trace diff against MAME.
- Timing: clock rate and drum/sensor timing affect sound pitch and rotation logic; validate against known WAVs and MAME.
- RNG and keypad debounce timing differences vs. real hardware.
- Legal status of ROM/assets (above).

## Verification
- `npm test`: opcode unit tests, ROM trace match vs `darktower.lst`, MAME golden traces, headless scenario tests.
- Manual: `npm run dev`, play a full game against the physical board per `darktowerrules.pdf` (setup, movement, each encounter type, battle, Bazaar, Tomb/Ruin, Dragon, win by Dark Tower with 3 keys); check audio matches `sounds/wav`; test on phone + offline PWA reload and snapshot restore.
- Phase 5: differential test report showing 0 divergences across N thousand random key sequences.

## Suggested first milestone
Phases 0–2: a Node CLI that boots `darktower.bin`, accepts key input, and prints the LED digits/drum position correctly through the opening sequence — proves the core before any UI work.
