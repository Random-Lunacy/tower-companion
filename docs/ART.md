# Drum artwork

The project does not include the game's artwork: the images belong to Hasbro. The drum window shows a
generated placeholder (the symbol's name on a coloured card) for any symbol you have not supplied.

You can add images of the symbols from **your own copy of the game** (for example your own scans or
photos of the drum). They are stored only in your browser (IndexedDB) and are never uploaded.

## How to add them
1. Prepare one image file per symbol, named as in the table below.
2. In the app, press **Artwork**, then **Choose image files**, and select any number of the files at once.
3. The dialog reports how many symbols now have artwork and lists any files it skipped (and why).
   You can add more later or press **Remove artwork** to go back to placeholders.

## File requirements
- **Names:** the symbol name in the first column below, for example `dragon.png`. Capitals, spaces,
  dashes and underscores are ignored (`Gold Key.PNG` works), and the extension is not checked beyond
  the file being an image.
- **Formats:** PNG, JPEG or WebP (anything the browser can display), up to 8 MB each.
- **Shape:** aspect ratio **10:7** (landscape). The drum window crops to fit, so other shapes still work
  but may lose their edges. The original game's symbols are small; **300 × 210 pixels or larger** looks
  good on phones and tablets.
- **Content:** the symbol on its own, as it appears in the tower's window. The tower lights one of three
  symbols on each drum position, so each file is a single symbol, not a strip.

## The 21 symbols
The drum has eight positions. Position 0 has no picture over the lamps: the window just glows when a lamp is lit, as in the tower's start-up lamp check, so there is nothing to supply for it. Each of positions 1 to 7 carries three symbols; the lit lamp selects which one you see.

| File name | Symbol | Drum position | Lamp |
|---|---|---|---|
| `warrior` | Warrior | 1 | upper |
| `food` | Food | 1 | middle |
| `beast` | Beast | 1 | lower |
| `scout` | Scout | 2 | upper |
| `healer` | Healer | 2 | middle |
| `gold` | Gold | 2 | lower |
| `goldkey` | Gold Key | 3 | upper |
| `silverkey` | Silver Key | 3 | middle |
| `brasskey` | Brass Key | 3 | lower |
| `dragon` | Dragon | 4 | upper |
| `sword` | Sword | 4 | middle |
| `pegasus` | Pegasus | 4 | lower |
| `wizard` | Wizard | 5 | upper |
| `bazaar` | Bazaar (closed) | 5 | middle |
| `keymissing` | Key Missing | 5 | lower |
| `victory` | Victory | 6 | upper |
| `warriors` | Warriors | 6 | middle |
| `brigands` | Brigands | 6 | lower |
| `cursed` | Cursed | 7 | upper |
| `lost` | Lost | 7 | middle |
| `plague` | Plague | 7 | lower |

Some collections of the game's artwork also include the game's logo (the words and picture of the Dark
Tower). That is not an image from the tower's drum, and the ROM never selects it, so the app does not use
it: a file named `darktower.png` is simply skipped when you add files.
