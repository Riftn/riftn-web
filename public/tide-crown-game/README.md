Tide Crown 2, The Outer Isles, is an original game by @arnoud on Riftn, sent in for the Arcade and shown there with their credit.

Source: https://tide-crown-2.arnoudvanderplas.chatgpt.site (version 2, build 06, 22 December 2026). One page, no outside files or requests. `manual.jpg` is the top of @arnoud's own poster, sent with the game.

Changes from the original:

- the optional simulated prize pool and its house share are left out (the community Cup below took its place, with no share for anyone)
- the layout fits a frame that cannot scroll, with room for the host's controls
- a Leave game button talks to the Arcade
- the match and saved maps go through the Arcade when the frame has no storage
- the manual shows the poster and opens on `#manual`, which the Arcade card links to

Look and flow, redone on 25 December 2026 (the rules code is byte for byte the same; only the drawing and the screens changed):

- new map art: shaded terrain, sandy coasts, shallows, territory borders, drawn unit and resource icons in place of text symbols
- a start screen with one tap Play now, rival count as buttons, the map key and the chronicle
- resource chips, a round bar and a scoreboard along the top
- the side panel as cards with picture buttons; on phones it is a sheet under the map
- Next unit beside End turn, which lights up once every unit has moved
- moves slide, hits show their damage, and notes on the map say what rivals did on their turn
- a results screen with each kingdom's score breakdown
- the side panel and the dialogs have their own scroll bar: a crown riding a filling tide
- drag the map with a mouse, Ctrl + wheel to zoom

The rules, the maps and the computer rivals are untouched.

Skill Cup, a mode of its own next to the normal game (whose maps stay random):

- nothing is left to chance. The map is drawn beforehand and shown to everyone, the computer rivals follow the set rules written under "How rivals play", and where the game's rules would roll a dice a Cup match always takes the first choice, counting from the top left of the map. The same moves always give the same score
- one Cup a week, free to enter, one scored run per account. Practice on the same map is unlimited and never counts
- the maps live in riftn-backend `src/tide-cup/tide-cup.maps.ts` and take turns in a fixed order
- the pot is off unless the server switches it on (`TIDE_CUP_POT`). Without it the Cup is played for the podium. With it, anyone can add Tokens as a gift to the winners, the three best scores share it all (50 / 30 / 20) and nobody takes a cut. A gift does not enter the giver, give extra runs or change a score. The Arcade page asks the player to confirm the amount itself, so the game frame alone can never spend Tokens
- every move of a scored run is handed to the Arcade page, which sends it to Riftn. The score is worked out on the server by playing the moves again with these same rules (riftn-backend `src/tide-cup`), never taken from this page
- a run is rebuilt from the moves Riftn holds, so a dropped game carries on where it stopped
- the Cup card only shows inside the web Arcade, which answers the page's `cup` messages (`src/lib/tide-cup-bridge.ts`)

If the rules in this page ever change, the copy in riftn-backend `src/tide-cup/tide-cup.rules.ts` has to change with them and both engine numbers go up, or Cup replays stop matching.

The web Arcade and the app load this same page. See LICENSE-TideCrown for who owns it.
