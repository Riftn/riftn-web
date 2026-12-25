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
- drag the map with a mouse, Ctrl + wheel to zoom

The rules, the maps and the computer rivals are untouched.

Community Cup, added on 25 December 2026:

- one Cup a week, free to enter, once per account: everyone plays the same map once, and the three best scores share the whole pot (50 / 30 / 20). Nobody takes a cut
- the pot is a sponsor pot: anyone can add Tokens to it. That is a gift to the winners. It does not enter the giver, give extra runs or change a score, and the page says so wherever Tokens can be added. The Arcade page asks the player to confirm the amount itself, so the game frame alone can never spend Tokens
- if nobody finishes a run, the pot carries over to the next week
- in a Cup run the map and the rivals' dice come from the Cup's seed, so every player meets the same match
- every move of a Cup run is handed to the Arcade page, which sends it to Riftn. The score is worked out on the server by playing the moves again with these same rules (riftn-backend `src/tide-cup`), never taken from this page
- a run is rebuilt from the moves Riftn holds, so a dropped game carries on where it stopped
- the Cup card only shows inside the web Arcade, which answers the page's `cup` messages (`src/lib/tide-cup-bridge.ts`)

If the rules in this page ever change, the copy in riftn-backend `src/tide-cup/tide-cup.rules.ts` has to change with them and both engine numbers go up, or Cup replays stop matching.

The web Arcade and the app load this same page. See LICENSE-TideCrown for who owns it.
