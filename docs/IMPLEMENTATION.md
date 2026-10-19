# How it works

Design notes for Tower Companion: what the hardware does, how each layer models it, and how the pieces are tested. The original project plan is in [PLAN.md](PLAN.md).

## The tower
- **Chip:** a TMS1400 with a 4096 × 8-bit ROM, 128 × 4-bit RAM (8 files of 16 words, addressed by X and Y), a 3-level call stack, 11 R outputs, 8 O outputs and 4 K inputs.
- **Pins:** R0–R2 drive the keypad columns, R4 enables the 75494 driver, R5–R7 are the lamps (lower, middle, upper), R8 powers the rotation sensor (read on K8), R9 is the drum motor and R10 the speaker. O0–O6 drive the LED segments and O7 selects the digit. K1/K2/K4/K8 read the key rows.
- **Keypad:** a 3 × 4 matrix (columns on R2/R1/R0, rows on K1–K8). The ROM's key-scan routine reports codes 0–11: Yes, Haggle, Tomb/Ruin, Dark Tower, Repeat, Bazaar, Move, Frontier, No, Clear, Sanctuary/Citadel, Inventory.
- **Display:** two multiplexed 7-segment digits. A TDO instruction loads the O latches through an output PLA from the accumulator and the status latch; the status latch becomes O7, the digit select.
- **Drum:** one drum with 8 positions. Position 0 has no film over the lamps (it is on show during the start-up lamp check, where the lamps light in turn); each of positions 1–7 carries three symbols, and the lit lamp picks which of the three you see. The motor turns it and a sensor produces pulses.

## CPU (`src/cpu`)
- `tms1400.ts` is the core: ROM, RAM, A, X (3 bits), Y (4 bits), status and status latch, PA/PB (page address and buffer), CA/CB (chapter), PC, the R and O latches, and a 3-deep ring for return addresses (PC, page and chapter). It has no browser or Node dependencies.
- The program counter is a 6-bit LFSR, not a binary counter (`NEXT_PC`); absolute ROM addresses are `(chapter << 10) | (page << 6) | pc`.
- **Status:** every instruction sets the status for the next one (1 unless it tests something); BR and CALL act only when it is 1.
- **Buffers:** `LDP` loads the page buffer and `TPC` copies it to the chapter buffer. A taken BR or CALL copies the buffers to the address registers. A CALL pushes the return address, page and chapter. RETN pops them and resets the buffers to the returned-to page and chapter. A not-taken BR or CALL leaves the buffers alone.
- `pla.ts` is the 32-entry output PLA indexed by (status latch, accumulator). Accumulator value 0xA is undocumented and outputs nothing.
- Behaviours inferred rather than documented: a failed CALL leaves the buffers untouched, SETR/RSTR ignore X, RAM powers up zeroed. Running whole play sessions against the assembler listing's labels (see Testing) found no contradiction.
- `disasm.ts` decodes opcodes in the assembler's syntax, used by the tests.

## Machine (`src/machine`)
- `darktower.ts` owns the CPU and peripherals. It exposes `runCycles`, `runMs`, `runUntil`, `runMsSkippingDrum`, `tap`, `powerOn` and `saveState`/`restoreState`. Outputs reach the peripherals through the CPU's output callback.
- **Clock:** one instruction is 6 oscillator periods; the oscillator is 425 kHz (about 70.8 instructions per millisecond). It was calibrated by matching the ROM's 16-note start-of-game tune to the notes transcribed from the original recording: best fit 425–430 kHz, 0.14 semitones rms pitch error. The note timing alone suggests about 412 kHz. `test/audio.calibration.test.ts` keeps it in tolerance.
- `keypad.ts` combines held keys with the driven R columns into the K rows. The drum sensor ORs into K8 while R8 is set.
- `display.ts` keeps an exponentially decaying brightness per segment (30 ms time constant), so a steadily refreshed digit reads as lit and a blanked one fades. `text()` gives the decoded characters (digits, `C`, `P`, `L`, `-`).
- `lamps.ts` follows R5–R7, and all three go dark while R4 is high (the 75494 enable).
- `audio.ts` logs every R10 edge with its timestamp.
- **Drum (`drum.ts`):** one revolution is 8 sensor pulses: a long home pulse (position 0, the blank one) followed by 7 short ones (positions 1–7). The motor only moves it while R9 is set. The ROM's ROTDRUM routine counts loop iterations while the sensor is high and treats a pulse longer than twice the previous short one as home. Short pulse 107 ms, home pulse three times that, 66 ms gaps. The 107 ms is the width at which ROTDRUM measures 38 counts, so after homing the ROM's RAM holds 0/0 = 0, 1/0 = 4, 2/0 = 12 (the value in the listing's comments).
- **Power-on RAM:** zeroed by default. Random contents leave the ROM's uninitialised flash countdown showing a stray digit for seconds before the `--` prompt; the game's own randomness comes from key timing, so zeroed RAM still gives varied games. A seeded noise fill is available for testing robustness.
- **Skipping the drum wait:** `runMsSkippingDrum(ms, boost)` runs emulated time `boost` times faster while the motor is on. The ROM never reads a clock, so it goes through exactly the same states as a normal run; pulse widths are untouched (shrinking them would break ROTDRUM's measurements). `wallCycles` is a real-time-equivalent clock that the speaker edges are stamped with, so audio keeps its pitch and timing across skipped stretches.

## Audio (`src/audio`, `src/ui/audio-out.ts`)
- The ROM makes sound by toggling R10. `SquareRenderer` turns timestamped level changes into samples (light low-pass, DC blocker) and is pure code, so the AudioWorklet in `speaker-worklet.ts` is a thin shell around it.
- `EdgeClock` maps emulated cycles onto the audio clock with an 80 ms lead and re-anchors after a stall, a power cycle or a restore. Edges already in the past are dropped rather than played in a burst.
- `motor.ts` synthesizes the drum motor sound (a rumble, a faint whine with a wobble, band-passed noise); nothing is sampled.
- Browsers only start audio after a user gesture, so the context is created on the first click or key press.

## Browser UI (`src/ui`)
- `tower-view.ts` draws the tower. The LED digits are SVG, with unlit segments faintly visible, and the buttons are HTML.
- `drum-frames.ts` maps drum position and lit lamp to a symbol: positions 1–7, three symbols each (see [ART.md](ART.md)). At position 0 the window glows when a lamp is lit and shows no picture.
- **Artwork:** the app ships no game artwork. `art-store.ts` keeps user-supplied images in IndexedDB matched by file name, and `placeholders.ts` generates a card for every symbol without one.
- `app.ts` runs the frame loop (a pacer caps catch-up at 100 ms), input (pointer, touch and keyboard), pause (also when the tab is hidden), the ROM loader, saved games, and the settings controls.
- **Saved games:** the machine state (CPU, RAM, drum) is stored every few seconds, on pause and when the page is hidden, and restored on the next visit. A **Power cycle** clears it.
- **Settings** (volume, mute, drum effects) are remembered per browser in localStorage. **Drum effects** switches off the spinning animation, the motor sound and the wait for the drum to turn.
- Internal storage names (IndexedDB database and localStorage key) are kept stable so stored data stays readable.

## Offline and installing
- `public/manifest.webmanifest` and original icons (`tools/gen-icons.ts`, no Hasbro artwork).
- `src/pwa/sw.template.js` is the service worker. A small Vite plugin in `vite.config.ts` fills in the precache list of the built files and a version taken from a hash of their contents. Any navigation is answered with the cached app shell, so the app opens offline.
- A new version waits until the player presses **Reload** in the update banner, so an update never swaps files under a game in progress.
- The worker never fetches or caches the ROM, artwork or saves: they live in IndexedDB.
- The build uses relative URLs (`base: './'`), so it works from any path or static host.

## Testing
- **Unit:** every opcode, the peripherals, the audio renderer and clock, settings, art-file matching and placeholders, the service worker against fake browser APIs, and the DOM view under jsdom.
- **Against the ROM** (needs `roms/darktower.bin`): scenarios that play through boot, level and player selection, Inventory, and Move; boot from 25 random power-on RAM contents; saved-state restore continuing identically; skipping the drum wait giving identical machine state; the clock calibration against the recorded tune.
- **Against the disassembly listing** (optional, needs a locally generated `test/fixtures/rom-map.json`, which is never committed because it is a disassembly of the ROM): the decoder reproduces every listed instruction, the PC chain matches the listing's order on all 64 pages, and during whole play sessions every taken BR/CALL lands on the listing's label and every RETN returns to its caller.
- Determinism: the CPU and machine have no wall-clock or random dependency; time is injected.

## Not built
- A hosted version. The repository is private for now.
- An in-app link to the rules PDF (the scan is large and belongs to Hasbro, so link out rather than bundle).
- A rules engine that works without the ROM, and the hardware replacement idea (see [PLAN.md](PLAN.md)).

## Before making the repository public
- The ROM, anything derived from it, third-party art and sampled sounds are kept out of the working tree, but the git history still contains an earlier ROM-derived fixture and copied art and audio. Publish from a fresh history, or rewrite it with `git filter-repo`.
