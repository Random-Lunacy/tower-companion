# Tower Companion — Roadmap

## Context
The 1981 Milton Bradley Dark Tower board game depends on an electronic tower (TMS1400 MCU, 12-button keypad, 2 seven-segment LEDs, 3 lamps, speaker, motor-driven drum with a rotation sensor) that often no longer works. The rest of the game (board, pieces, cards) is fine. Goal: a web app that stands in for the tower so a physical copy can still be played.

**Approach:** emulator first, rules engine later. Emulate the tower's TMS1400 running the user's own copy of the original ROM, with the same keypad, display, lamps, speaker and drum around it. The app is a web app (PWA, TypeScript). How the built system works is described in [IMPLEMENTATION.md](IMPLEMENTATION.md); this file is about direction.

**Principles**
- Nothing that belongs to Hasbro is committed: the ROM and artwork are supplied by the user (see `assets/SOURCES.md` and [ART.md](ART.md)); sound is synthesized.
- The emulator core stays portable (no browser or Node dependencies) so it can be reused outside the browser.
- Test against the real ROM wherever possible, and keep the tests deterministic.

## Built
Foundations, in the order they were built:
1. **Emulator:** the TMS1400 core, then the keypad, display, lamps, speaker and drum around it, with a headless command-line harness for scripted play.
2. **Browser app:** the tower view, ROM loader, pause, saved games, user-supplied artwork with generated placeholders, and optional drum effects.
3. **Sound:** the ROM's speaker output synthesized as audio, the emulated clock calibrated against the original tower's tune, and a synthesized motor sound.
4. **Installable and offline:** manifest, icons and a service worker that caches the app (never the ROM, artwork or saves).

## Next: release
- Host the app as a static site with a "how to play with a physical copy" guide.
- Before the repository goes public: publish from a fresh git history (or rewrite it), since earlier history contains material that is no longer in the tree.
- Decide on hosting. The repository is private for now, GitHub Pages from a private repository needs a paid plan, and a public site makes the app's code public (the app contains no Hasbro material).
- Link out to the rules PDF rather than bundling it (it is a large scan and Hasbro's).

## Polish ideas
- Check and tune the phone portrait and landscape layouts on real devices.
- Tune the drum rotation animation and the LED flash rates.
- A resonant filter to imitate the original speaker's harsher tone (optional).

## Later (optional): rules engine
- A clean-room TypeScript engine of the game state and odds, derived from the behaviour of the emulator, exposing the same peripheral interface.
- Use the emulator as the oracle: differential and fuzz tests with identical key sequences and forced random values, fixing divergences until the outputs match. Benefits: no ROM dependency, and easier extensions (saved games, multiplayer scoring, variants, accessibility).
- It is also the route to a ROM-free distributable; artwork and sound would still need review.

## Later (stretch): drop-in replacement for the original tower
Goal: restore a dead physical tower by replacing the TMS1400 (28-pin DIP) with a modern MCU board that behaves identically at the pins.
- **Approach:** port the emulator core to C/C++ (or CircuitPython for a first pass; the community DarkTower rebuild project already targets a CircuitPython board) and run the real ROM on an RP2040 (Pi Pico) or ESP32; an Arduino-class AVR is likely too small or slow. Keep the core pure and portable so the TypeScript and C versions share test vectors. The rules engine is an alternative payload if the ROM can't be used.
- **Pin mapping:** 4 K inputs (K1/K2/K4/K8) read with pull-downs; 11 R outputs (keypad columns R0–R2, 75494 enable R4, lamps R5–R7, sensor R8, motor R9, speaker R10); 8 O outputs (segments and digit select). The emulated chip must scan R0–R2 and sample the K lines in step with the original timing; the R8 sensor shares the K8 line.
- **Electrical:** the original runs from a 9 V battery with Vdd/Vss reversed (Vdd is the battery negative) and PMOS-style drive; measure real levels with a scope or multimeter before wiring. Add level shifters and protection and a regulator (9 V to 3.3 V); drive the existing 75494 driver, lamps, motor and speaker through their original circuitry rather than from GPIO.
- **Form factor:** a small PCB with a 28-pin DIP header or socket plug that fits the original footprint (check whether the original chip is socketed or soldered; the tower may need desoldering). Designed in KiCad, with a ROM/flash update path and a USB port for debug.
- **Validation:** bench-test against the headless harness with a logic analyzer, then in the tower: boot, keypad, display, lamps, drum rotation (sensor timing is the main risk) and sound pitch.
- **Open question:** access to a known-good tower to capture reference pin traces would greatly de-risk this.

## Risks and open items
- Behaviours of the chip that the documentation doesn't spell out (see [IMPLEMENTATION.md](IMPLEMENTATION.md)) are inferred from the ROM's observed behaviour and could differ from real hardware in rare cases.
- Real drum timing and keypad debounce differ between towers; the app models one plausible drum.
- Legal status of the ROM and artwork: they stay with their owner and are user-supplied; the code is MIT.

## Verification
- `npm test`: unit tests, ROM scenarios, and (with a locally generated map) a check of the CPU against the disassembly listing.
- Manual: play a full game against the physical board (setup, movement, each encounter type, battle, Bazaar, Tomb/Ruin, Dragon, winning at the Dark Tower with all three keys), including on a phone, offline, and after resuming a saved game.
- For the rules engine: a differential test report showing no divergence from the emulator across many thousands of random key sequences.
