# Performance

Sizes are from the production build, compressed with gzip. Frame times are measured on a laptop with an Apple chip at 1440 by 900, and on the same machine with its processor slowed four times and a window of 390 by 844.

| What                                                     | Size   |
| -------------------------------------------------------- | ------ |
| The page itself, with its styles and the first soft seed | 42 KB  |
| Script of the first screen                               | 18 KB  |
| three.js and the stage, loaded after the first paint     | 156 KB |
| The plant, drawn on another thread                       | 18 KB  |

The version before this one scrolled at 9.3 ms (95th percentile) with a longest frame of 25.5 ms, and at 9.9 and 18.6 ms with the slow processor. Closing the menu for the first time took a frame of 58 ms: one shader was finished only then. All of them are finished before the first frame now. The frames of this version have not been measured yet.
