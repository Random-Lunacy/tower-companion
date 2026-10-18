# Asset and ROM sources

All of the below are Milton Bradley / Hasbro IP or derived from it; they are for local development and not committed (ROM) or pending a licensing decision (art/sound).

- ROM (`darktower.bin`, 4 KB TMS1400 dump): `~/repos/Dark-Tower/darktower.bin`, originally from Sean Riddle's TMS1400 page. Copy to `roms/` (git-ignored).
- Disassembly, RAM map, pinout, PLA docs: `~/repos/Dark-Tower`
- Drum screens, digits, buttons, heralds, rules PDF, sound effects (wav/mp3/midi): `~/repos/DarkTower` (`images/`, `sounds/`, `doc/`)

## ROM checksum
`darktower.bin` SHA-256: `56ac0ec14aebd8ff4fe2895bf846be3a9a21c155d3367970fd141aa4ad7c2955` (verify with `node tools/checksum.ts`).

## Copied into this repo
- `assets/screens/*.png` (22 drum symbol frames, 150x105): copied from `~/repos/DarkTower/images/screens/png`. The digit and button PNGs in that repo are Apple "CgBI" PNGs that browsers cannot decode, so the UI draws the LED digits (SVG) and buttons (HTML/CSS) itself.
- `assets/sounds/motor.mp3`: drum motor loop, from `~/repos/DarkTower/sounds/mp3/motor.mp3`. The tower's beeps and tunes are not sampled: they are synthesized from the ROM's speaker output. The recordings in that repo (`sounds/wav`, `midi2csv`) were used only to calibrate the clock rate (see `test/audio.calibration.test.ts`).
