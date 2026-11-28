# Contributing

Thanks for your interest in Tower Companion. Bug reports, fixes and improvements are welcome.

## Before you start

For anything larger than a small fix, please open an issue first so we can agree on the approach. [docs/PLAN.md](docs/PLAN.md) lists the roadmap, and [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md) explains how the emulator and app fit together.

## Do not commit Hasbro material

*Dark Tower* belongs to Hasbro. Pull requests must not include:

- the tower ROM (`roms/darktower.bin`) or anything generated from it, such as `test/fixtures/rom-map.json`;
- a disassembly listing (`darktower.lst`);
- the game's artwork, sounds or music, or scans of its rules.

These paths are git-ignored; please keep it that way. Anything you add must be your own work or under a license that permits it, with its source recorded in [assets/SOURCES.md](assets/SOURCES.md).

## Setup

You need Node.js 22.18 or newer and npm.

```bash
npm ci
npm run dev      # local dev server
npm test         # run the tests
npm run build    # type-check and build
```

Tests that need the ROM or the listing map skip themselves when those files are missing, so the suite runs without them. If you have your own ROM, copy it to `roms/darktower.bin` to run the full suite (see the README for how to verify it and generate the listing map).

## Pull requests

- Branch from `main` and keep each pull request focused on one change.
- Add or update tests for behavior you change.
- Make sure `npm run build` and `npm test` pass; CI runs both.
- Update the docs if the change affects how the project is used or built.
- Describe what changed and why in the pull request.

By contributing you agree that your contribution is licensed under the project's [MIT license](LICENSE).
