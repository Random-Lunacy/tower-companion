# Sources and what this repository contains

Tower Companion is unofficial companion for the 1981 Dark Tower board game, for when the electronic tower has failed.

This repository contains original code and documentation only. Nothing from Hasbro / Milton Bradley, and nothing generated from their ROM, is committed:

- **ROM** (`darktower.bin`, 4 KB TMS1400 dump): supplied by the user, kept in git-ignored `roms/` for development and in the browser's IndexedDB at run time. Its known-good SHA-256 is `56ac0ec14aebd8ff4fe2895bf846be3a9a21c155d3367970fd141aa4ad7c2955` (verify with `node tools/checksum.ts`). A dump is available from Sean Riddle's TMS1400 page.
- **Disassembly listing** (`darktower.lst`, community work in the `Dark-Tower` repo): used locally to cross-check the CPU emulator. The map generated from it (`test/fixtures/rom-map.json`) is git-ignored.
- **Drum artwork**: not included; players add images of their own game's symbols in the app (see `docs/ART.md`). Without them the app shows generated placeholders (`src/ui/placeholders.ts`).
- **Sound**: nothing is sampled. The tower's beeps and tunes are synthesized from the ROM's speaker output, and the drum motor sound is generated in code (`src/audio/motor.ts`). Recordings and MIDI transcriptions of the original sounds in the `DarkTower` repo were used only to calibrate the clock rate (`test/audio.calibration.test.ts`) and are not included.
- **Reference material** used while building the emulator: the TI TMS1000 series data manual and the TMS1400 information sheet (documentation only; no code was copied from MAME or other emulators).

The code in this repository is MIT licensed (see `LICENSE`); that license does not cover the ROM, the game's artwork, sounds or name. All copyrights and trademarks in the game remain with Hasbro.

"Dark Tower" is a trademark of Hasbro. This is an unofficial fan project and is not affiliated with or endorsed by Hasbro.
