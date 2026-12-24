# Dormant

**Feeling.** Patience with something small and alive.

**The law.** Ink is what has been lived. Pencil is what is still to come. What has grown is coloured by hand, and each scene has one strong colour: a seed, a root tip in carmine, one green leaf, a worm, five dabs of paint, a flower.

**The main scene.** One herbarium sheet, one accession. A real seed lies on it under a macro lens. It wakes, turns into an engraving, and one continuous camera follows the plant from the first root to the flower and back to a seed. The day you came is a real date, and the ink really stops there.

**Why it is drawn and not photographed.** A plant that grows for half a year cannot be filmed for a visitor who came for a minute. A drawing can be honest about that: it shows what is a fact and what is a plan.

## Decisions

- **Palette.** The sheet is the cold grey-green of old herbarium paper, not cream. The ink is iron-gall, nearly black with green in it. Everything else is one coloured thing at a time, painted the way plates used to be. The strongest is the flower's own pigment, a different one for each species. The wax is bottle-green so that it does not compete.
- **Type.** Old Standard follows the botanical printing of the 1900s and has a real Cyrillic. Libre Franklin carries everything that has to be read quickly. Dates and days are written by a pen, stroke by stroke, in the order a hand would make them.
- **One buffer of strokes.** The plant is a single mesh of ribbons. Each point knows the day it appears, so growth, wind and distance are uniforms and nothing is uploaded while you scroll. Drawing into a texture was tried on paper first and dropped: it blurs as soon as the lens comes close.
- **The seed is geometry.** Tubercles, ribs and hooks are in the mesh, single coat cells and dust are in the shader. All twelve are modelled at true size in millimetres, which is why the catalogue can show them at one scale.
- **The drawing leaves room for words.** Botanical plates were often left unfinished near the caption. The shader does the same, so text never needs a panel behind it.
- **No animation library.** Everything that moves on the sheet follows one number, and the drawer and the labels are CSS transitions, because those can be turned round halfway.

## The one event

You hold a seed until it wakes, and half a year later a bud opens under the same hand and its colour takes the whole sheet.

For ten scenes the sheet is ink, pencil and a little grey green. Colour is held back on purpose, because it is needed once. The petals are real sheets in space: they stand rolled in the bud and come down one after another, about four seconds in all. Then the paint lets go of them and runs to the edges of the screen, pools, and drains away as the camera follows the falling petals down to the seed. A visitor who only scrolls sees the same thing: the flower opens by itself in the middle of its scene, and never leaves it closed.

The beginning is the same gesture in a small key. The seed comes out of minus eighteen under hoarfrost, several thousand needles of ice rooted in its coat. A hand held still melts them from the middle outwards, the thermometer climbs to plus twenty, the coat shivers and splits, and the root leaves through that split.

## After it is yours

Taking a seed into care changes the sheet, and the change is there after a reload and in the other language.

- The first screen has a tag on a string with the keeper's name and the wax, where the button was. Nobody is asked to take what they already look after.
- The ink goes further. The sheet catches up with the plant in the bank on the day of adoption, which is day 41, so the days that were a warning in pencil on the first visit are written in ink. The tag leads straight to the last of them.
- The last drawer is shut, sealed, with the name on its label.
- The form shows the same closed drawer, a way to give the seed back and a way to choose another one.

## Where the invitation stands

"Take it into care" appears three times and always says the same: under the first seed, on day 9 where the ink ends, and on the last drawer, where it becomes your name. The scenes between are for looking.

## Storyboard, computer

1. The seed lies under rime in the right half, 1987 is written by hand. Held, it thaws, breathes and splits.
2. The wash runs down, the seed becomes an engraving, a root made of cells pushes out.
3. One root tip, hairs, grains of sand.
4. The seedling comes up bent double and straightens.
5. Day 9: the end of the ink.
6. A leaf across the whole screen, in pencil, with a few thin strokes of a test brush on it.
7. A long way down: roots, stones, a worm, fungus threads with light in them.
8. An almost empty sheet. Somebody tries out brushes, and there is still no colour on it worth the name.
9. A bud in rain, under cloud.
10. The bud opens under the hand, and its colour floods everything.
11. The colour drains, the petals drop past the lens, and a dry capsule is left. Real seeds fall out of it, the lens goes down after the first one and stays with it: the sheet ends on the picture it began with.
12. The vault wall. One drawer is open, and it closes with your name on it.

## Storyboard, phone

The same twelve, each framed again: the subject takes the full width above and the words keep the lower third. In scenes 4 and 5 the soil line is at a third of the height, so the words stand in the ground. The catalogue becomes a list with the seed at true scale beside its name.

## Windows that are neither

An upright tablet is staged as a sheet held in two hands: the drawing above, the words below, both larger than on a phone. The camera is told how much of the window the words have taken and puts the soil line, the seed and the flower into what is left. A low window, such as a phone on its side, keeps the computer's composition with shorter words, and the label of the seed gives up its place. The rule for all of them: at any stop the headline is whole, stays for at least 0.6 of a screen, and nothing is drawn under it. A test walks the sheet in steps of a fifth of a screen at six sizes and counts.

## Models

Twelve seeds (`art/seeds.py`), the open drawer with five packets, the aisle and the wax seal (`art/vault.py`), the last wall with a drawer for each species (`art/keep.py`). All are built by script and can be made again from nothing.
