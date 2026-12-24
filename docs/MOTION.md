# How things move

**The law.** Living things grow and never jump. Dead things have weight and stop with a knock.

| What                            | Rule                                                                                                                                    | Numbers                                                    |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Path of the camera              | follows the scroll through one exponential filter                                                                                       | time constant 110 ms, the same at any frame rate           |
| Distance                        | zoom by equal ratios, sideways travel tied to it                                                                                        | the thing you travel towards does not drift                |
| Hold                            | the middle 60 % of an act is held still enough to read                                                                                  | the ends are shared with the neighbours                    |
| Seed falling                    | free fall, one knock, rest                                                                                                              | 0.93 s down, 0.57 s for the knock, height 3.4 seed lengths |
| Seed in the hand                | follows the finger one to one, then friction                                                                                            | decays by e in 0.38 s                                      |
| Seedling                        | bends out of the soil and straightens                                                                                                   | bend of 2.9 rad opens between day 4.7 and 6.3              |
| Stem in the breath of a pointer | spring                                                                                                                                  | stiffness 26, damping 3.4: three visible swings            |
| Drawer (menu)                   | steel on runners: starts at once, brakes, touches the stop and gives 0.8 % back                                                         | 0.78 s out, 0.42 s in, can be reversed halfway             |
| Drawer (vault)                  | heavier, falls into its slot                                                                                                            | 0.8 s with one knock                                       |
| Herbarium label (language)      | the corner lifts, the sheet follows, then it drops                                                                                      | 0.56 s each, 26 ms apart, under 0.95 s in all              |
| Wax button                      | warm and soft under the pointer, stamped when pressed                                                                                   | 0.35 s to soften, 0.06 s to stamp                          |
| Words                           | laid down behind one moving edge, never half transparent: from the left by hand, down with the wash, up with the shoot, across the leaf | 0.5 s in, 0.2 s out                                        |
| Seed in the hand                | rime melts from under the palm, breath quickens, the coat shivers and splits, the sheet walks down after the root                       | 1.7 s held, then 2.8 s; let go early and it cools in 2.4 s |
| Bud under the hand              | five petals unroll one by one with a small overshoot, then the paint runs out to the edges                                              | 4.4 s, closes in 0.5 s when you go back                    |
| Colour leaving                  | drains downwards in fingers while the petals tumble past                                                                                | tied to the scroll                                         |
| Room for words                  | the drawing clears out of the way before the words are there                                                                            | closes in about 0.1 s                                      |
| Wax that refuses                | the seal splits and shivers once, the fault is written by its field                                                                     | 0.28 s                                                     |
| Pen numerals                    | one stroke at a time, in writing order                                                                                                  | 0.62 s for a stroke                                        |

**Reduced motion.** The camera stands still in each act and the acts fade into each other. The seed is already lying there, the drawer is already open, labels change without peeling. Wind, rain and dust stop.

**At rest.** When the tab is hidden the loop stops. Resolution drops only when frames are late and at most once in forty frames.
