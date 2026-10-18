# Dark Tower Companion

A web app (PWA, TypeScript) that stands in for the electronic tower of Milton Bradley's 1981 *Dark Tower* board game, so a physical copy can still be played when the original tower hardware no longer works.

Approach: emulate the tower's TMS1400 microcontroller running the original ROM, with on-screen keypad, LED digits, lamps, drum, and sound. A clean-room rules engine (validated against the emulator) and a drop-in microcontroller replacement board for the real tower are later/stretch goals.

See [docs/PLAN.md](docs/PLAN.md) for the full project plan.

## Status
- M0 (tooling) and M1 (TMS1400 CPU core) are done. Next: M2, the machine peripherals and a headless harness that boots the ROM.
- See [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md) for the milestone map.

## Getting started

### Prerequisites
- Node.js 22.18 or newer (the tools in `tools/` are TypeScript files run directly with `node`, which relies on built-in type stripping; developed on Node 26).
- npm.

### Setup
```sh
npm install
```

The tests that run the real ROM need your own copy of `darktower.bin` (4096 bytes). It is not committed. Put it at `roms/darktower.bin` (git-ignored) and verify it:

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

### Run and build
```sh
npm run dev                     # Vite dev server (currently just a placeholder page)
npm run build                   # type-check, then bundle to dist/
```

### Regenerate the ROM map
`test/fixtures/rom-map.json` is generated from the assembler listing `darktower.lst` in the Dark-Tower disassembly repo and is committed. To regenerate it:

```sh
node tools/gen-rom-map.ts /path/to/Dark-Tower/darktower.lst
```
The path defaults to `~/repos/Dark-Tower/darktower.lst`.

## Layout
- `src/cpu` TMS1400 core · `src/machine` peripherals · `src/ui` browser UI · `src/rules` future rules engine
- `test` unit/trace/scenario tests (`test/helpers/rig.ts` is the ROM test rig) · `tools` helper scripts · `assets` art and sound · `roms` local ROM (git-ignored) · `docs` plan and implementation map
