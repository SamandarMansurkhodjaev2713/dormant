# Dormant

A seed bank for people who can wait. You choose a seed that has been asleep for decades, and it grows on a herbarium sheet at the speed of the real plant. What has already happened is in ink. What is still to come is in pencil.

![The first screen: a corn cockle seed under a macro lens](docs/media/cover.jpg)

**[Open the site](https://samandarmansurkhodjaev2713.github.io/dormant/)** · [по-русски](https://samandarmansurkhodjaev2713.github.io/dormant/ru/)

Dormant is invented. The species are real. The numbers, places and keepers are examples, and the form is a demo that sends nothing.

## What to try

- Hold the frozen seed, tap it, or press "Warm the seed". It warms from minus eighteen to plus twenty, the coat splits, and the sheet follows the root down.
- Scroll slowly from day 1 to day 189. The camera never cuts.
- On day 159 keep your hand on the bud. Five petals unroll one after another, and the only strong colour of the whole story takes the sheet.
- Look at the date on day 9: it is today, and the ink really stops there. Come back tomorrow and there is a little more.
- Press **Another seed**. Each of the twelve grows into its own plant with its own flower.
- Change the language in the middle of the page. The label peels off, the plant stays.
- Type a name at the very end and close the drawer.
- Take a seed into care and come back to the first screen: the button is a tag with your name now, and the ink has gone further.

## Run it

```bash
npm ci
npm run dev       # http://localhost:5173
npm run check     # types, lint, format, build, tests
```

Node 22 or newer. The tests need `npx playwright install chromium webkit` once.

Add `?no=05131` to the address to put another accession on the sheet, or `?day=70` to see the ink of a later day.

## How it is made

| Folder        | What is in it                                                                      |
| ------------- | ---------------------------------------------------------------------------------- |
| `src/content` | the twelve accessions and every word, in English and Russian                       |
| `src/drawing` | the pen: strokes, leaves, flowers, roots, soil. Pure geometry, no graphics library |
| `src/motion`  | the path of the camera through the eleven scenes                                   |
| `src/gl`      | paper, ink and seed shaders, and the one stage that draws them                     |
| `src/ui`      | scroll, hand, drawer, forms, change of language                                    |
| `src/pages`   | turns content into finished HTML at build time                                     |
| `art`         | Blender scripts and seed models                                                    |
| `scripts`     | pack the models and pictures for the web                                           |

The whole plant is one mesh of pen strokes. Every point knows the day it appears, so growing is a single number in a shader. It is drawn on another thread, which keeps the page free. More in [docs/DIRECTION.md](docs/DIRECTION.md) and [docs/MOTION.md](docs/MOTION.md), measurements in [docs/PERFORMANCE.md](docs/PERFORMANCE.md), and the arguments against it in [docs/CRITIQUE.md](docs/CRITIQUE.md).

## Rebuild the pictures

```bash
blender -b -P art/seeds.py -- export      # models
node scripts/pack-seeds.mjs               # to public/models
blender -b -P art/vault.py -- aisle seal  # any shot, see the top of the file
blender -b -P art/keep.py -- wall front    # the last screen
blender -b -P art/pressed.py -- sheet     # the herbarium sheet
python scripts/pack-art.py                # to public/img, with the Python inside Blender
python scripts/far.py                     # the first blurred look of each seed, kept inside the page
node scripts/paper.mjs                    # the tile of paper under every page
node scripts/stills.mjs                   # plants and scenes, taken from the site itself
node scripts/cover.mjs http://localhost:4173/  # the picture a messenger shows with a link
```

## Licence

Fonts are under the SIL Open Font License, see `licences/` and [CREDITS.md](CREDITS.md). Everything else was made for this project.
