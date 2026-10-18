# Dark Tower Companion

A web app (PWA, TypeScript) that stands in for the electronic tower of Milton Bradley's 1981 *Dark Tower* board game, so a physical copy can still be played when the original tower hardware no longer works.

Approach: emulate the tower's TMS1400 microcontroller running the original ROM, with on-screen keypad, LED digits, lamps, drum, and sound. A clean-room rules engine (validated against the emulator) and a drop-in microcontroller replacement board for the real tower are later/stretch goals.

See [docs/PLAN.md](docs/PLAN.md) for the full project plan.

## Status
Initial setup only. Next milestone: a Node CLI that boots the ROM and reproduces the opening sequence (plan phases 0-2).

## Layout
- `src/cpu` TMS1400 core · `src/machine` peripherals · `src/ui` browser UI · `src/rules` future rules engine
- `test` unit/trace/scenario tests · `tools` helper scripts · `assets` art and sound · `roms` local ROM (git-ignored)
