# Battle music: where it comes from

All six tracks are from OpenGameArt. The licence field on each page says **CC0** (public domain: any use, no credit needed). The two by Emma_MA were read on 28 Dec 2026 UTC, the other four on 29 Dec 2026 UTC.

A match draws one of `battle`, `theme`, `rpg` and `fight` at random, never the one of the match before. A Tournament final always has `final`.

| In the game | Track | Author | Page | The page's own words |
|---|---|---|---|---|
| `public/battle/music/battle.mp3` and `music/battle.ogg` (a match) | QaziJamJam orchestral battle theme, 3:54 | Emma_MA | https://opengameart.org/content/qazijamjam-orchestral-battle-theme | "This track has been released into the public domain as of January 2017." |
| `public/battle/music/theme.mp3` and `music/theme.ogg` (a match) | Battle Theme A, 1:35 | cynicmusic | https://opengameart.org/content/battle-theme-a | "CC0 Public Domain license is the best!" |
| `public/battle/music/rpg.mp3` and `music/rpg.ogg` (a match) | Battle RPG Theme, 2:51 | CleytonKauffman | https://opengameart.org/content/boss-battle-theme | "Looped: Yes." |
| `public/battle/music/fight.mp3` and `music/fight.ogg` (a match) | Fighting is not an option, 1:10 | CleytonKauffman | https://opengameart.org/content/rpg-battle-theme-ii | "Suitable for Battle, Boss & Adventure." |
| `public/battle/music/final.mp3` and `music/final.ogg` (a Tournament final) | Epic Boss Battle, 2:03 | Juhani Junkala (SubspaceAudio) | https://opengameart.org/content/boss-battle-music | "Loops seamlessly!" |
| `public/battle/music/tense.mp3` and `music/tense.ogg` (an Active Pokémon has 30 HP or less) | Determined Pursuit (epic orchestra loop), 1:48 | Emma_MA | https://opengameart.org/content/determined-pursuit-epic-orchestra-loop | "This track is in the public domain as of January 2017. No attribution necessary." |

Cut by `tools/battlefx/music.py` from the files on those pages (made equally loud, 24 kHz, 64 kbit/s; the three mp3 files also cut to a whole number of beats, so they loop without a gap). No music from the Pokémon games is used, and none may be added. A new track needs a row here first: its page, its author and its licence.

Since v165 each track is there twice: `.ogg` (Opus, 40 kbit/s, about 40% smaller) and the `.mp3` for a browser that can’t read Opus, such as an iPhone before iOS 18.4. `tools/battlefx/music.py` makes both from the original files.

# Ripparoo (the pack game): music and sounds, v169

Its own two tracks, one drawn at random each visit, never the one of the visit before. Not used anywhere else in Pikadex. The licence field on each page said **CC0** on 29 Dec 2026.

| In the game | Track | Author | Page | The page's own words |
|---|---|---|---|---|
| `public/rip/stroll.ogg` and `rip/stroll.mp3` | Cozy Puzzle In-Game 1, 2:10, bossa nova with flute and mallets | MintoDog | https://opengameart.org/content/cozy-puzzle-in-game-1 | "This music is loopable." |
| `public/rip/sunny.ogg` and `rip/sunny.mp3` | Cozy Puzzle Title, 1:01 | MintoDog | https://opengameart.org/content/cozy-puzzle-title | "Title music for puzzle game." |

The sounds are recordings of real foil, cards and a kalimba, all CC0, cut into one file, `public/rip/sounds.mp3`.

| Heard when | Recording | Author | Page |
|---|---|---|---|
| The pack is held | Candy Wrapper Crinkle | BluetoothBoy | https://freesound.org/s/269338/ |
| The pack is torn | Opening a Bag of Chips | G.M_Isaac | https://freesound.org/s/860264/ |
| The pack is torn (second take) | crisp packet opening | lolamadeus | https://freesound.org/s/144173/ |
| Light moves over a foil card | tinfoil 05 | Anthousai | https://freesound.org/s/337524/ |
| Cards come out, slide, turn over, are squared up | Casino Audio 1.1 (only its card-handling recordings) | Kenney | https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips |
| A good pull | G4 soft - kalimba | hollandm | https://freesound.org/s/691805/ |
| The very best pulls, faintly | Glock-G4 | hollandm | https://freesound.org/s/693357/ |

Cut by `tools/ripparoo/sounds.py`; played by `public/ripfx.js`.
