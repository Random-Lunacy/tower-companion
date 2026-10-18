# Implementation Map

Turns `PLAN.md` into ordered, verifiable work items. Each milestone ends with a gate that must pass before moving on. Phases 5 (rules engine) and 7 (hardware) are out of scope here until M1–M5 ship.

## Key facts from the source repos (drive the design)

- ROM is 4 KB, 8-bit words; `darktower.lst` gives address ↔ opcode ↔ source for every instruction (5,458-line `.asm`). This is the primary oracle for the CPU.
- Opcode table (`Instructions.txt`) is standard TMS1000/1100 family, validated against the die PLA. Output PLA (A → segments) is documented in the pinout file.
- Pin map: R0–R2 keypad columns, R4 75494 enable, R5–R7 lamps, R8 rotation sensor (shares K8), R9 motor, R10 speaker; O0–O6 segments, O7 digit select; K1/K2/K4/K8 key rows.
- Keypad matrix (col/row) is in the pinout file; the PROMPT routine returns key codes 0–11 in Y (Yes, Haggle, Tomb, Dark Tower, Repeat, Bazaar, Move, Frontier, No, Clear, Sanctuary, Inventory).
- Drum: 7 positions × 3 rings (`Dark Tower Info.txt`); position/ring live in RAM and are driven by `ROTDRUM` using sensor pulses.
- Display is multiplexed (O7 selects digit, R4 gates it); `6/12` bit 3 tracks the selected digit.

## M0 — Tooling baseline
- `npm install`; confirm `npm test` / `npm run dev` / `tsc` run on the scaffold (add `vite.config.ts`, `index.html`, `src/main.ts` stub, vitest config).
- `tools/gen-rom-map.ts`: parse `darktower.lst` into the git-ignored, local-only `test/fixtures/rom-map.json` (it is a disassembly of the ROM, so it is never committed) (`{addr, opcode, mnemonic, label}[]`) plus the absolute↔chapter/page/offset mapping.
- Copy `darktower.bin` into git-ignored `roms/`; add `tools/checksum.ts` and record the expected SHA-256 in `assets/SOURCES.md`.
- **Gate:** scaffold builds; ROM map JSON generated; bin checksum recorded.

## M1 — CPU core (`src/cpu/`)
1. `pla.ts`: 32-entry table indexed by (status latch, A) → O-latch pattern from the pinout file; `TDO` uses it (this chip has no `CLO`/`COMC`; 0x0B is `TPC`).
2. `tms1400.ts` state: `rom[4096]`, `ram[8][16]` nibbles, `A, X(3b), Y(4b), status, statusLatch, PA, PB, PC(6b), CA, CB, CL, SR(3-deep stack), R(11b), O(8b)`.
3. Decoder as a 256-entry table, one function per opcode (grouped: register/memory, arithmetic w/ carry–borrow into status, bit ops `SBIT/RBIT/TBIT1`, constants `TCY/TCMIY/LDX/LDP/TCMIY`, branches `BR/CALL/RETN`, I/O `TKA/KNEZ/SETR/RSTR/TDO/CLO`).
4. PC: 6-bit LFSR counter (not binary increment) — implement `nextPC()` and a lookup used by tests to convert to absolute ROM address. Branch/call page-buffer and chapter rules per TI manual (`tms1400info.pdf`); `status` gating of BR/CALL.
5. `step()` returns executed address + opcode; single-cycle model (clock rate applied at machine level).
- **Tests:** per-opcode unit tests (table-driven from the manuals); a "straight-line" test running `darktower.bin` with no inputs and asserting the executed address sequence matches the `.lst` flow for the first N instructions (N grown until the first K-input poll).
- **Gate (met):** decoder reproduces all 4096 listing entries; PC chain matches the listing on all 64 pages; `AD2B10` README vector passes; boot reaches the `ROTDRUM` call with the documented RAM init; zero branch-target / return-address mismatches vs the listing labels; no stack over/underflow.
- **Deferred to M2:** the `ROTDRUM` landmark (0/0=0, 1/0=4, 2/0=12) needs a real drum pulse model (ROTDRUM measures pulse widths; uniform pulses never converge). The `LC0` vectors in `Dark Tower Info.txt` are not used: the routine is not named in the symbol file.
- **Open CPU assumptions (verify in M2 with more coverage):** failed CALL leaves PB/CB untouched; RETN resets PB/CB to the returned page/chapter; SETR/RSTR ignore X; O-PLA input 0xA outputs nothing; RAM powers up zeroed.
- **Risk handling:** if the sequence diverges, bisect with a MAME `printf` trace (`curpc,a,x,y,status`) — capture once and store as `test/fixtures/mame-boot.trace`.

## M2 — Machine + peripherals (`src/machine/`)
Build in this order, each with unit tests:
1. `keypad.ts`: `press(key)/release(key)`; given current R0–R2 outputs, produce K1/2/4/8. Includes R8/K8 sensor OR-ing.
2. `display.ts`: sample O/R4 each cycle, accumulate per-digit on-time → stable 2-digit value + blank/flash state (persistence filter over ~a frame of cycles).
3. `lamps.ts`: R5–R7 → 3 booleans (with same persistence).
4. `drum.ts`: state machine — motor R9 on → advance position every *T* cycles, toggle sensor per mechanical detent; expose `(position 0–?, ring)`. Reverse-engineer *T* and detent geometry from `ROTDRUM` in the asm, validate with MAME's `mbdtower` driver.
5. `audio.ts` (data only here): record `{cycle, R10}` edge log; Web Audio comes in M4.
6. `darktower.ts`: owns CPU + peripherals, `runCycles(n)`, `runMs(ms)` using oscillator rate derived from 43 kΩ / 56 pF (verify against MAME; tune from WAV pitches in M4), `snapshot()/restore()`.
7. `tools/cli.ts`: headless harness — script of `{t, key}` → prints digits, lamps, drum, R10 edge count.
- **Scenario tests (`test/scenarios/`):** power-on intro; player/level select; Move to a result; Frontier/Sanctuary/Bazaar/Tomb entry. Assertions on LED text + drum frame.
- **RNG:** expose `seed` mode (fixed free-running-counter phase) for deterministic tests; real mode uses wall-clock key timing.
- **Status: done.** Drum model: 1 long home pulse + 7 short pulses per revolution, motor-gated; short pulse 130 ms is tuned so ROTDRUM ends with 0/0=0, 1/0=4, 2/0=12 (the listing landmark). Display uses decaying per-segment brightness for persistence. Oscillator assumed 350 kHz (instruction = 6 clocks), to be calibrated in M4.
- **Gate (first milestone from PLAN):** CLI boots the real ROM, takes keys, and reaches the player-count prompt with correct digits and a settled drum.

## M3 — Browser UI (`src/ui/`)
- **Status: implemented; core path checked by hand in a desktop browser** (boot, setup prompts, Inventory with lamps and drum symbols, Power cycle, Move turns incl. nothing/lost/Dragon outcomes). The remaining manual checklist from the M3 PR (resume, pause, Change ROM, phone layouts, location keys) was completed by the maintainer before merging. Done: tower view, frame loop with pacing cap, ROM loader + IndexedDB, saved games, pause, keyboard/touch input. Not done: responsive polish after real-device testing, drum rotation animation beyond a simple stripe overlay (M4). LED digits are SVG and buttons are HTML because the art repo's digit/button PNGs are Apple CgBI files that browsers can't decode. Art copied: `assets/screens/` (22 frames).
- `tower-view`: layout from the real unit; drum window maps `(position, ring)` → `assets` frame (build `assets/drum-map.json` from the 27 screen images); 2× 7-seg SVG with brief afterglow; 3 lamps; 12 buttons with pointer + keyboard bindings.
- Main loop: `requestAnimationFrame` drives `runMs(dt)` with a cap to avoid catch-up spirals; pause on `visibilitychange`.
- ROM loader: file picker → SHA-256 check → IndexedDB; blocking onboarding screen when no ROM.
- Save/restore: `snapshot()` to IndexedDB on pause/unload; "Resume game" on launch.
- Responsive layouts (phone portrait, tablet landscape); haptics on press.
- **Gate:** play a full turn sequence in the browser on desktop + phone with silent audio.

## M4 — Audio + polish
- **Status: implemented; sound checked by ear by the maintainer against a physical tower (very close, if not identical).** Done: oscillator calibrated to **425 kHz** by matching the ROM's start-of-game tune to `intro.mid` (pitch error 0.14 semitones rms, pace within 3%; locked in by `test/audio.calibration.test.ts`; drum pulse timing re-derived so the ROTDRUM landmark still holds); `SquareRenderer` (pure, tested) + `EdgeClock` (emulated cycles to audio-clock time, 80 ms lead, re-anchors after stalls) behind an AudioWorklet; a synthesized drum motor sound (`src/audio/motor.ts`) keyed to R9; mute, volume (persisted), and a ♪ visual cue that also lights when muted.
- The WAV recordings in `~/repos/DarkTower/sounds/wav` were not usable for pitch: they ring at the speaker's ~2.7 kHz resonance whatever the note. The MIDI transcriptions were.
- Not done: tune drum animation timing and LED flash rates by eye/ear.

## M5 — PWA
- **Status: implemented locally (no public deploy, by decision while the repo is private); install and offline behaviour not yet checked in a real browser.** Done: `public/manifest.webmanifest` and original icons (`tools/gen-icons.ts`, no Hasbro artwork; 192/512, maskable, Apple touch); a hand-written service worker (`src/pwa/sw.template.js`) filled in at build time by a small Vite plugin in `vite.config.ts` (precache list of the built files, version = hash of their contents); update banner (the new version waits until you press Reload, then the page reloads into it); relative `base: './'` so it works from any path; safe-area padding for installed iOS. The worker is unit-tested against fake browser APIs (`test/pwa.sw.test.ts`).
- Nothing from the game is cached by the worker: the ROM, art and saves are in IndexedDB and are never fetched.
- Not done: the deploy workflow and hosting (held until the repo is public and licensing questions are settled), an in-app link to the rules PDF (the scan is 24 MB and Hasbro's; link out rather than bundle).

## Cross-cutting
- **Testing layers:** unit (opcodes) → listing trace → MAME trace → scenarios. CI via `npm test` + `tsc --noEmit`.
- **Determinism:** CPU/machine have no wall-clock or `Math.random` dependency; time is injected.
- **Performance:** TMS1400 is ~hundreds of kHz; a tight typed-array loop in TS is ample. Avoid per-step allocations.
- **Licensing:** ROM/art/sound never committed to a public remote; keep `assets/` provenance in `SOURCES.md`.

## Open decisions
1. **UI layer:** vanilla TS (recommended; UI is tiny) vs Preact/Svelte.
2. **Assets:** copy art/sounds into this repo's `assets/` (private repo) vs reference sibling repos at build time via a script.
3. **MAME access:** is MAME installed locally to capture golden traces? If not, M1 relies on the `.lst` flow only, with a weaker oracle for status-latch/page-buffer quirks.
4. **Clock rate:** derive from RC values, or calibrate empirically from WAV pitches (recommended: start from MAME's value, calibrate in M4).

## Release hygiene (licensing prep)
- The ROM, anything derived from it, third-party art and sampled sounds are kept out of the repository. Art is user-supplied (`docs/ART.md`) with generated placeholders; the motor sound is synthesized.
- **Before making the repository public:** the git history still contains the earlier ROM-derived fixture and the copied art/motor sample (removed from the tree in this change). Publish from a fresh history (or rewrite it with `git filter-repo`), then add the LICENSE.

## Drum effects option
"Drum effects" in the top bar (remembered per browser, on by default) controls the drum's spinning animation, its motor sound **and the wait for it to turn**. Off: the picture changes straight away.

The ROM never reads a clock: ROTDRUM counts loop iterations while the sensor is high, so only the number and relative width of the sensor pulses matter, not how long they take. With effects off the machine therefore just runs 30x faster in emulated time whenever the drum motor (R9) is on (`DarkTower.runMsSkippingDrum`). Pulse widths are untouched (shrinking them would break the ROM's measurements and its "home pulse is more than twice a short pulse" test), so the ROM goes through exactly the same states as a normal run (`test/machine.scenarios.test.ts` checks that equal emulated cycles give equal state). Speaker edges are stamped with `wallCycles`, a real-time-equivalent clock, so audio keeps its pitch and timing.
