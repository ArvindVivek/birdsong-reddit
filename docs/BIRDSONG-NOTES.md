# Birdsong, prototype notes

A bird plays five notes on six wires at dawn. Copy the tune by perching a bird on a wire in each of five columns, then Sing. The game takes the place of `wirebirds`, whose folder is kept only as the source of the seeded dice.

## The goal line

"Copy the tune the bird plays."

It is on screen from the first picture to the last move, on a cream cloud under the name, at 22 px (20 px at 320 wide), weight 600.

## The rule in one sentence

Hear five notes, perch one bird in each column on the wire you think rang, and Sing: each note comes back right, and is locked with a tick, or wrong, and that wire is struck out in its column, with six tries in all.

## How a day plays

1. The board opens and the tune plays once: five plucks, 300 ms apart. Five dots step in with it in the cream strip over the wires. Each dot is one step up, one step down or level with the one before, so the strip shows the shape of the tune and never its wires. The dots stay for the whole day, and a tune cut short by a tap still leaves all five on the strip. A page that opens straight on the board has had no tap yet, so that first tune is silent and only the dots are seen. Hear again then beats twice and rests, over and over, until it is tapped or a try is sung. Nothing else on the page asks for a tap.
2. Every wire has a gold perch in every column. Tap one and a bird lands there, the wire twangs and rings its note. One bird a column: a tap on another wire in the column moves it, and a tap on its own wire rings it again.
3. The sun at the foot is the Sing button. It is cream while a column is empty and turns gold, with rays, when five birds are perched. A tap before then points at the first empty column and says "Perch a bird here".
4. Sing plays the try as a tune, then marks each new note from left to right. Right: a tick pops on the bird, feathers fly, and it is locked ("In tune"). Wrong: the bird shakes and leaves, and a cross stays on that wire in that column for the rest of the day ("Wrong wire"). A struck wire and a locked bird refuse a tap and say why ("Already tried", "Locked in").
5. Hear again plays the day's tune at any time. The count beside the sun is the try you are on. It stays on that try while the try is sung and marked, and steps on when the marks have landed.
6. When all five are right the birds lift off the wires, a flock rises past them, and a recorded dawn chorus is heard. A tap skips it.
7. The result card: the day's engraved bird on a large plate, a headline, "Try 3 of 6", "Today's singer: marsh wren", the tune written as five birds on six small wires, and six bars for the tries today's real players took at this level, yours dark and marked "You". Copy puts a line on the clipboard that gives nothing away. "Hear the flock" moves on.
8. The shared screen: the flock sits on the wires of today's tune, three to a note, and sings it in time. Under them is the line "The whole flock sings the tune you copied." (the shell lays today's real stats over it), then Hear again, Next day and the thread line "Did you play by ear or by the dots?".

Score: the tries used. Mark: three pips for three tries or fewer, two for four to six, one when the tune is not found. Headlines: "Note perfect" for one try, "Sweetly sung" for two or three, "Tune caught" for four to six, "Flown away" when it is not found.

## Playing with the sound off

Nothing depends on hearing it. A muted player has the dots and the marks.

- There are 7776 possible tunes. The dots cut that to the tunes with one shape, and a day's tune is only used when at least 50 tunes share its shape, so the dots never give the answer away.
- Every wrong try strikes one wire in each open column. After five wrong tries one wire is left in a column, so the sixth try is forced and right. `test.js` proves this for all 7776 tunes.
- A solver that is given only the dots and the marks finishes each of the 30 days in five tries or fewer, with one to spare. The self-test plays a whole day this way through real taps.
- A listener is quicker: the first try can be right.

It follows that a day cannot be lost through the page. "Flown away" and the single pip stay in the rules for a board with fewer tries, and the test covers them on a board of two tries.

## The tutorial

A practice board of three wires and three notes: low, high, middle. It cannot be failed, a wrong tap costs nothing, and it teaches with the sound off because the dots, the ticks and the cross carry all of it. The goal line is put away while it runs and the board sits low, so the words have a clear band of sky.

| Step | Kind | Words on screen | What happens |
|---|---|---|---|
| 1 | Watch | "Watch the song go up and down." | The three notes play and three dots step in, with the feather on the first dot. |
| 2 | Try | "Tap a wire for each note." | The feather rests on a wire in each column in turn. It leads to the right wire twice and to a wrong one last, so a struck-out note is seen. Any wire in the column is taken. |
| 3 | Finish | "Sing, then fix any struck-out note." | No feather. The player taps Sing, sees two ticks and a cross, moves the last bird and sings again. |
| Last | | "Now copy today's tune." | One button, "Play today". |

Nineteen words in three steps, seven at most in a step. The pointer is the game's own, a cream quill feather with a gold point. The question mark replays the tutorial at any time, the result included, and the day is given back as it stood.

## Theme sheet

- Art style: a flat layered landscape at dawn. From the back: a sky in two stops, far hills, middle hills, near hills, the ground, then poles, wires and birds. Each layer is one flat color, paler with distance. No outlines, no texture, no shadows on the scene.
- Palette of eight: sky top `#D9CCF2`, sky foot `#FFD9BF`, far hills `#C6B4E4`, middle hills `#A48CCF`, near hills `#7A5EB0`, ink `#2A1840` (poles, wires, birds, words), cream `#FFF6E6` (panels and marks), sun gold `#FFB627`. Gold is the one accent. It is kept for the moves of the game (the perches, Hear again, Copy and the sun), the ring that points at them, and the warmth that creeps into the sky as tries go by, which means nothing. Help and sound are cream discs with ink glyphs, so they never shout over the board.
- The engraved bird keeps its own colors and its own paper. The plate behind it is `#F1E3C4`, read from the rims of the seven pictures.
- Face: Fredoka, one variable file. Weight 500 for sentences, 600 for the name, the goal, labels and numbers. Name 24 px, goal 22 px, button labels 20 to 24 px, sentences 18 px, headline 30 px, score 48 px.
- Packs: seven engravings of songbirds, `met-918291` to `met-918294` and `met-918307` to `met-918309`, in `assets/art/birds`. Each is scaled and masked by a round plate and nothing more. Hills, poles, wires, birds, marks, the feather and the sun are own drawing.
- Button shape: round sun discs. Help and sound are 48 px and cream, Hear again and Copy are 72 px and gold. The main button is the sun itself, a half disc 64 px tall on the horizon, 200 px wide (166 px at 320).
- Marks: a tick on a cream disc and a cross on a cream disc. They are shapes in ink on cream and do not lean on a color.
- Motion signature: a bird hops as it lands and the wire twangs under it. The hills drift a few pixels with each try. On a win the flock lifts up and to the right.
- Effects in three sizes. A tap: the hop and the twang, nothing else. A right note: the tick pops, seven feathers burst from the bird, a cream ring opens, and "In tune" floats up. A win: 2.4 seconds, five birds leave their wires, 64 birds in three sizes rise, feathers fall, the sky warms. A wrong note shakes the bird and never the frame. No effect blocks a tap and the frame never flashes.

## Sound table

One recorded pluck is the only voice until the win. It is `pluck-002.wav`, measured at 625.5 Hz: the D sharp above C5, nine cents sharp. Each wire moves it by a fixed number of semitones with the nine cents taken off: C5 -3.09, D5 -1.09, E5 +0.91, G5 +3.91, A5 +5.91, C6 +8.91. None is over nine. No note is varied, so a wire always rings exactly its pitch. The six notes are a five-note scale, so any tune is sweet.

| Event | Name | File under `assets` | Volume | Why this sound |
|---|---|---|---|---|
| A bird lands on a wire | `tap` | `sounds/interface/pluck-002.wav` at the wire's note | 0.35 | The wires are strings. A short dry pluck, 154 ms, one clear pitch. One note for one tap. |
| Each note of a tune: the day's tune, Hear again, a try at Sing, the flock | `note` | the same file | 0.55 | The same string, so a try can be told against the tune. Every note is laid out up front, 300 ms apart, and the tune before is stopped first. Nothing is layered and nothing plays behind. |
| A tutorial step | `step` | the same file at E5 | 0.5 | The same voice. It is left out where a tune is already sounding. |
| A right bird is locked | `right` | `sounds/swishes/swish-12.wav` | 0.7 | A flick of wings, 68 ms: air, not string, so it is not taken for a note. It climbs with a run of right notes. |
| A wire is struck out | `wrong` | `sounds/sfx-2/sfx100v2-footstep-wood-03.wav` | 0.5 | A soft knock on wood, 128 ms: the pole. Different in kind from the swish. |
| The tune is found | `win` | `sounds/birds/birds-peak.wav` | 0.9 | A real dawn chorus, 2.2 seconds, as the flock lifts. It starts only when the try has been played and marked, and it is stopped before any tune plays. |

Sound switched back on rings the top wire once, and Copy rings the bottom one. Help, Hear again, Sing and Next day make no click of their own: each starts a tune. A tap that does nothing makes no sound.

## Content

- Three levels, picked on the first screen (Medium preselected): Easy 4 notes, Medium 5, Hard 6, over C5, D5, E5, G5, A5 and C6. Each has 30 tunes from its own seed, its own done record (`variant` `easy`, `''`, `hard`), stats and practice days.
- A tune is used only when it has three different notes or more, no hop over three wires, one repeated note at most, 50 or more tunes with its shape, and five tries or fewer for the solver that cannot hear. That count is the level's par, and it must fall in the level's range: Easy 1 to 3, Medium 1 to 5 (the day as it always was), Hard 4 to 5. Length alone barely moves par, since a longer tune gives the dots more to show.
- No two days share a tune. The shape differs from the day before, and day 30 from day 1, since the days wrap.
- The day number picks one of seven engraved songbirds in turn: song sparrow, marsh wren, gray catbird, hooded warbler, hermit thrush, chipping sparrow, bay-breasted warbler. The bird is named as today's singer. The tune is the game's own and is never said to be what that bird sings.

## Sizes

Heights at 390 and at 320, which are the same in play:

- Play: title block 76, gap 4, goal 32, gap 4, dots 44, gap 4, six wires 264 (44 apart), gap 8, controls 72, foot 4. Total 512. Columns are 64 px wide at 390 and 56 px at 320.
- Tutorial: title block 76, clear band for the words 172, dots 44, gap 4, three wires 132, gap 8, controls 72, foot 4. Total 512.
- Result at 390: title 58, card 366, gap 12, controls 72, foot 4. Total 512. At 320: title 58, card 344, gap 34, controls 72, foot 4. Total 512.
- Shared: title 60, flock 216, gap 6, share line 72, gap 8, controls 72, gap 28, thread line 34, foot 16. Total 512.

Word counts outside the board, as the checker counts them: first screen 16, play 16, result 24, shared 24. Tutorial: 19 words in three steps.

Smallest text: 18 px, with lower-case letters 8.9 px tall as drawn. Button labels are 20 px or more. Taps in the board are 44 px tall and 56 px wide or more.

## What the prototype fakes

- The crowd. The bars count real players at your level by tries, from the shell's stats for the day; with fewer than three players the card says "You're one of the first to play today", and with no stats at all (practice, a past day, the server out of reach) the bars are left out. No numbers are ever made up.
- Nothing is posted. Copy puts one line on the clipboard, such as `Birdsong #2: 3/6 ♪××♪× ♪♪×♪× ♪♪♪♪♪`, and the thread line is only a prompt.
- The day number comes from the address or from the shared script's own count, not from a calendar. Next day steps through the 30 days and day 30 wraps to day 1.

## What changed from wirebirds, and why

The earlier game was a route puzzle: a wren crossed six wires in eight hops, past crows, to eat berries, over two flights, and the route was then sung. The sound was built from oscillators and laid in layers. The verdict on it was that it sounded poor and that nobody could tell how to play.

- Sound is now the puzzle. The route, the crows, the berries, the nest boxes, the two flights, undo, the songbook and the round of eight tunes are gone.
- One recorded pluck, moved to an exact pitch, replaces every made sound. One note for one tap, a tune laid out up front at an even pace, nothing behind it.
- Marks are right or wrong only, as a tick and a cross. There are no arrows and no colors to read. Every earlier try stays on the board as struck wires and locked birds.
- The dots are a second clue that needs no hearing, so the game can be finished muted.
- The win is a recorded dawn chorus after the tune, never over it.
- Kept: birds on wires at dawn, six wires, and the seeded dice. The old shared kit in `../kit` is not used.

## What differs from the card

- The title block is 76 px, not 48, so that the plate and three lines of 18 px words fit. To pay for it the wires are 44 px apart at both widths and the try count moved from the dots to the foot.
- Hear again is a 72 px disc, not a bar, so that Sing can be the widest thing on the row.
- The result line reads "Today's singer: marsh wren", without "the".
- A day cannot be lost, as set out above.

## How to open

Open `index.html`. It loads `../core`, the face from `../assets/fonts/fredoka` and the pictures from `../assets/art/birds`. Nothing is fetched from anywhere else.

Files: `index.html`, `birdsong.css`, `logic.js` (rules, tunes, dots, the solver), `art.js` (drawings), `ui.js` (the page), `sounds.js` (the six sounds), `test.js` (`node test.js`).

Options after a `#`, joined with `&`: `day=1` to `day=30`, `w=390` or `w=320`, `embed=1`, `mute=1`, `tut=1`, and `demo=start`, `play`, `result`, `community`, `tutorial`, `help` or `selftest`.
