# Asset and ROM sources

All of the below are Milton Bradley / Hasbro IP or derived from it; they are for local development and not committed (ROM) or pending a licensing decision (art/sound).

- ROM (`darktower.bin`, 4 KB TMS1400 dump): `~/repos/Dark-Tower/darktower.bin`, originally from Sean Riddle's TMS1400 page. Copy to `roms/` (git-ignored).
- Disassembly, RAM map, pinout, PLA docs: `~/repos/Dark-Tower`
- Drum screens, digits, buttons, heralds, rules PDF, sound effects (wav/mp3/midi): `~/repos/DarkTower` (`images/`, `sounds/`, `doc/`)

## ROM checksum
`darktower.bin` SHA-256: `56ac0ec14aebd8ff4fe2895bf846be3a9a21c155d3367970fd141aa4ad7c2955` (verify with `node tools/checksum.ts`).
