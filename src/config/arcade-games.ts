import { translateCopy as _translateCopy } from '@/i18n/copy';
import { ARNOUD, COCHRANIZ3R, type ArcadeCreator } from './arcade-creators';
/**
 * The Arcade registry.
 * ====================
 * One entry per playable game, and the single source of truth behind
 * `/arcade` (the grid) and `/arcade/:slug` (the player).
 *
 * WHY A REGISTRY AT ALL
 * ---------------------
 * Before the Arcade there was no list. Each game was hard-wired to exactly one
 * theme — Riftoff to `war`, Jungle Trail to `jungle` — and reachable
 * only by switching to that theme and then pressing an arrow key at the right
 * moment. Nothing enumerated them, so nothing could show them together, and a
 * player who never touched the theme picker had no way to learn either game
 * existed. King's Gambit is bound to no theme at all and would have had nowhere
 * to live.
 *
 * So the Arcade is the front door and this file is its index. The theme
 * launchers keep working exactly as they did — the arrow-key offer inside the
 * War and Jungle themes is a nice piece of stagecraft and stays — but they are
 * now a second way in, not the only one.
 *
 * WHAT AN ENTRY OWNS
 * ------------------
 * Everything about a game that is not the game: its copy, its art, its credit,
 * and the two things that differ per engine — how its URL is built (each reads
 * its settings differently, and one of them reads them from the *hash*), and
 * how long its boot takes, which is what the progress readout is modelled
 * against. The player component knows none of that.
 *
 * ADDING A GAME
 * -------------
 * Vendor the build under `public/<slug>-game/` with a README recording the
 * upstream and the commit, add its licence at the repo root, add the
 * `Access-Control-Allow-Origin` block to `public/_headers` if the frame is
 * sandboxed (it must be), then add an entry here. Nothing else needs editing —
 * the grid, the routes and the SEO all read this list. `src/test/arcade.test.ts`
 * holds the contract to the parts that live outside it.
 */

import { isWeakHardware, probeGpu, readRenderer } from '@/lib/game-gpu';

/**
 * Provenance bookkeeping, NOT page copy.
 *
 * This is deliberately not rendered anywhere. Attribution is satisfied in the
 * repo — the full licence text sits at the root and each vendored build's
 * README records its upstream and pinned commit — and the games are expected to
 * change substantially, so a card that named a specific upstream project would
 * go stale and misattribute. What this is still for: keeping each game tied to
 * the licence file we actually ship, which `src/test/arcade.test.ts` asserts.
 */
export interface ArcadeGameCredit {
  /** Upstream project name, as its authors write it. */
  name: string;
  /**
   * Upstream repository, where there is one.
   *
   * Absent for a game that was commissioned rather than found: Street Slayer
   * was written for Riftn and delivered as a build, so there is no public
   * repository to point at and inventing a plausible one would be worse than
   * saying nothing. `src/test/arcade.test.ts` asserts the shape when it is set.
   */
  url?: string;
  /** Who wrote it, as they sign their own work. */
  author?: string;
  /** SPDX-ish short name, or 'Proprietary' for the commissioned one. */
  licence: string;
  /** Full licence text in the repo. The test checks this file exists. */
  licenceFile: string;
}

/** What the host must tell the player before it hands over the viewport. */
export interface ArcadeGameCapability {
  ok: boolean;
  /** Short, shouty reason. Rendered as the panel's kicker; '' for none. */
  reason: string;
  /** A sentence a non-technical player can act on. */
  detail: string;
  /** It would run, only slowly: the panel offers to start it anyway. */
  canTry?: boolean;
}

export interface ArcadeGame {
  creator?: ArcadeCreator;
  /** URL segment under /arcade, and the key everything else joins on. */
  slug: string;
  title: string;
  /** One line, card-sized. */
  tagline: string;
  /**
   * One sentence, and deliberately kept to roughly the same length as every
   * other entry's — the cards sit in one grid row, so a description that runs
   * two lines longer than its neighbours is visible as a ragged block even
   * though the buttons still line up. Keep new entries in the same band.
   * Doubles as the meta description for /arcade/<slug>.
   */
  description: string;
  /** Verb for the card's button — these are different kinds of game. */
  action: string;
  /** Card art: the poster of the game, or a capture from it. */
  art: string;
  /** The art already carries the game's name, so the card does not print it again. */
  artTitled?: boolean;
  /**
   * Optional looping clip for the card, with `art` as its poster. A video
   * rather than a GIF: the God's Eye capture was a 6.2 MB GIF, the same loop
   * as H.264 is ~0.5 MB. The GIF itself stays in public/arcade because the
   * mobile app still loads it by URL.
   */
  artVideo?: string;
  /** Alt text for the art. */
  artAlt: string;
  /** Optional logo and wordmark, fitted without cropping on the arcade card. */
  brand?: string;
  credit: ArcadeGameCredit;
  /**
   * Resolve the frame URL, including any engine settings. Called once, when
   * the player mounts — calling it again on a re-render would reload the
   * iframe and restart the boot from zero.
   */
  buildUrl: () => string;
  /**
   * How fast the loading screen fills on a first visit, in ms: it is 63% full
   * after this long. From then on it goes by how long the game took last time.
   */
  bootTauMs: number;
  /**
   * The game paints a loading screen of its own as soon as its page is there.
   * The host then only shows the first picture of that same screen, underneath
   * it, until then: see components/app/arcade/loaders.
   */
  hasOwnBootScreen?: boolean;
  /**
   * The game can be played against other signed-in people. The host then shows
   * a lobby first and carries the room's messages to the frame: see
   * lib/arena/arena-session.
   */
  online?: boolean;
  /**
   * What kind of online play: 'arena' (the default) is free for all up to 8;
   * 'coop' is two players on the same side (Street Slayer).
   */
  onlineKind?: 'arena' | 'coop';
  /**
   * How to play, one short line each. Shown on the loading screen, which is
   * the one moment a player is waiting with nothing to do, and mirrored in the
   * game's crawler page (`src/test/arcade.test.ts` holds the two together).
   */
  controls?: string[];
  /**
   * `postMessage({ source })` value the frame uses to report readiness, when it
   * reports at all. Without one, the frame's own load event opens the loading
   * screen: right for a game that has its menu up by then.
   */
  readySource?: string;
  /**
   * `postMessage({ source })` value the frame uses to ask to be closed, from a
   * button inside its own settings or pause menu. Every game here has one,
   * because the host's corner link cannot be clicked while a pointer lock is
   * held — see lib/game-exit-request. Same name as `readySource` where a game
   * has both; kept separate so a game can have one bridge without the other.
   */
  exitSource?: string;
  /**
   * The game asks this page to keep its unfinished match, under its
   * `exitSource` name, because its frame has no storage. See lib/game-save-bridge.
   */
  saves?: boolean;
  /** The game has a store inside it that takes tokens through this page. See lib/game-store-bridge. */
  store?: boolean;
  /**
   * The game runs the weekly community Cup and asks this page to speak to
   * Riftn for it, under its `exitSource` name. See lib/tide-cup-bridge.
   */
  cup?: boolean;
  /**
   * The game has its own manual, which its page opens on `#manual`. The card
   * grows a quiet "How to play" button that goes straight there.
   */
  manual?: boolean;
  /** Extra `allow` permissions beyond the baseline. */
  allow: string;
  /**
   * Sandbox for this frame. Absent means ARCADE_SANDBOX, which is what every
   * vendored game gets and must keep. Set only for a game written in this
   * repository — see FIRST_PARTY_SANDBOX.
   */
  sandbox?: string;
  /** Preflight for this engine specifically. */
  checkCapability: () => ArcadeGameCapability;
  /**
   * Where this game's online-multiplayer surface lives, for the game that has
   * one. The card grows a second, quieter button; games without the field are
   * untouched.
   */
  onlineHref?: string;
  /**
   * The same game played by correspondence: days per move against a friend,
   * with a push on your turn (riftn-backend src/games). Another quiet button.
   */
  slowHref?: string;
  /** Host the opt-in Riftn community-presence bridge for this globe. */
  socialPresence?: boolean;
  /**
   * This game's board, for the games that are a competition.
   *
   * Absent for the three that are not. Jungle Trail and Trenchstar are places
   * to be rather than things to win, and Riftoff generates a different
   * world every boot, so a table of who did best in it would be comparing
   * scores from different games. Ranking those would be inventing a
   * competition and then asking people to lose it.
   */
  leaderboard?: ArcadeGameBoard;
  /** Playable by link only. See UNLISTED_ARCADE_GAMES. */
  unlisted?: boolean;
}

/**
 * A game's board.
 *
 * The two kinds differ in exactly one place — where the numbers come from —
 * and nowhere else. `ArcadeLeaderboard` reads this and draws either.
 */
export interface ArcadeGameBoard {
  /**
   * `ladder` is a rating derived from matches the server refereed: nothing
   * submits to it, it IS the games, counted. `run` is a board of best
   * attempts, reported by the game as it plays and accrued against the
   * server's own clock — see supabase/functions/arcade-score.
   */
  kind: 'run' | 'ladder';
  /** i18n key: heading, and the name of the figure in the right-hand column. */
  valueLabelKey: string;
  /** i18n key: what an empty board says. A prompt, not an apology. */
  emptyLineKey: string;
  /**
   * `postMessage({ source })` value the frame reports its run under. Run
   * boards only, and the same name as `exitSource` where a game has both —
   * kept separate so a game can have one bridge without the other.
   */
  runSource?: string;
}

/**
 * Vendored builds under `public/`. Each is overridable with an env var so a
 * game can be pointed at a standalone deploy without a code change; unset, the
 * app serves its own copy and works out of the box.
 */
const CHESS_URL = (import.meta.env.VITE_CHESS_GAME_URL as string | undefined) || '/chess-game/crown.html';
const WAR_URL = (import.meta.env.VITE_WAR_GAME_URL as string | undefined) || '/war-game/index.html';
const JUNGLE_URL = (import.meta.env.VITE_JUNGLE_GAME_URL as string | undefined) || '/jungle-game/index.html';
const SLAYER_URL =
  (import.meta.env.VITE_STREET_SLAYER_URL as string | undefined) || '/street-slayer-game/play.html';
const TRENCHSTAR_URL =
  (import.meta.env.VITE_TRENCHSTAR_URL as string | undefined) || '/trenchstar-game/index.html?v=20261213-atelier';
const LOVE_LOCK_URL =
  (import.meta.env.VITE_LOVE_LOCK_BRIDGE_URL as string | undefined) || '/love-lock-bridge-game/index.html';
// Too big to sit in this repository, so it has a site of its own.
const BARCA_URL =
  (import.meta.env.VITE_BARCA_URL as string | undefined) || 'https://barna-rush.pages.dev/';
const GODS_EYE_URL =
  (import.meta.env.VITE_GODS_EYE_URL as string | undefined) || '/gods-eye-game/index.html?v=yPIb7IAb';
// It has a site of its own, so it can grow without this one being built again.
const SMASHED_URL =
  (import.meta.env.VITE_SMASHED_URL as string | undefined) || 'https://smashed-game.pages.dev/';
// So does this one: lastchadstanding.com, from its own repository.
const LAST_CHAD_URL =
  (import.meta.env.VITE_LAST_CHAD_URL as string | undefined) || 'https://lastchadstanding.com/play';

/**
 * Shared preflight for the two engines that are WebGL2-only and heavy.
 *
 * An unknown renderer passes. The extension that exposes it is withheld by
 * some browsers, and blocking on "we could not tell" would lock out machines
 * that run these games perfectly well.
 */
function requireHardwareWebgl(what: string, needsWebgl2: boolean): ArcadeGameCapability {
  const gpu = probeGpu();

  if (!gpu.webgl) {
    return {
      ok: false,
      reason: _translateCopy("copy.c87d62b143c8", { defaultValue: "NO WEBGL" }),
      detail: _translateCopy("copy.ec00487a8201", { defaultValue: "This browser can't show 3D. Turn on hardware acceleration in its settings." }),
    };
  }
  if (needsWebgl2 && !gpu.webgl2) {
    return {
      ok: false,
      reason: _translateCopy("copy.752f425c6767", { defaultValue: "WEBGL2 UNAVAILABLE" }),
      detail: _translateCopy("copy.128cd05c1f6d", { defaultValue: "This browser reports WebGL 1 only, and {{value1}} requires WebGL 2. Updating the browser or the graphics driver usually resolves it.", value1: what }),
    };
  }
  if (gpu.software) {
    return {
      ok: false,
      reason: '',
      detail: _translateCopy('arcade.slowBody', { defaultValue: 'This browser isn\'t using your graphics card. Turn on hardware acceleration in its settings, or play anyway.' }),
      canTry: true,
    };
  }

  return { ok: true, reason: '', detail: gpu.renderer };
}

/**
 * Preflight for the one engine that is not a 3D engine.
 *
 * Deliberately far softer than {@link requireHardwareWebgl}, and the difference
 * is not an oversight. Construct 2 asks for WebGL and falls back to canvas2d by
 * itself, and this is 2D sprite work at 854x480 — it plays fine on a software
 * rasteriser, which is exactly the case the 3D games have to refuse. Blocking
 * on a missing or slow GPU here would lock people out of a game that would have
 * run. So the only answer that means anything is "this browser will not give
 * any page a drawing surface at all".
 */
function requireCanvas(): ArcadeGameCapability {
  // SSR / prerender: nothing to test, and a false negative here would render
  // the "cannot play" panel into the HTML a crawler sees.
  if (typeof document === 'undefined') return { ok: true, reason: '', detail: '' };

  try {
    if (!document.createElement('canvas').getContext('2d')) {
      return {
        ok: false,
        reason: _translateCopy("copy.e4e7dadb6c2b", { defaultValue: "NO CANVAS" }),
        detail: _translateCopy("copy.a4fc0068efec", { defaultValue: "This browser is not giving any page a 2D canvas to draw on, which usually means canvas is switched off in its settings or by an extension." }),
      };
    }
  } catch {
    // A browser that throws rather than returning null is not one we can say
    // anything useful about. Let it try.
    return { ok: true, reason: '', detail: '' };
  }

  return { ok: true, reason: '', detail: readRenderer() };
}


/**
 * Baseline sandbox for every arcade frame.
 *
 * `allow-same-origin` is deliberately absent, and must stay absent. Every game
 * here is third-party code served from this app's own origin, so granting it
 * would hand that code real access to app storage, cookies and the parent DOM.
 * Withholding it forces an opaque origin instead.
 *
 * Two consequences worth knowing before touching this, both learned the hard
 * way and both documented in the vendoring READMEs: a module `<script>` entry
 * in an opaque-origin frame is fetched with `Origin: null` and needs an
 * `Access-Control-Allow-Origin` header or the browser drops it silently, and a
 * URL-addressed Web Worker cannot be constructed at all (which is why the
 * chess build inlines its engine).
 *
 * There is no `allow-fullscreen` here because the HTML spec has no such
 * sandbox flag. Fullscreen is a permissions-policy feature and is granted per
 * frame through the `allow` attribute, which every registry entry sets. Adding
 * the token back grants nothing — the browser drops it and logs a parse error
 * on every game load.
 */
export const ARCADE_SANDBOX = 'allow-scripts allow-pointer-lock';

/**
 * The sandbox for a game WE wrote, in this repository.
 *
 * The baseline above exists because the arcade hosts third-party engines. That
 * is not what Trenchstar is: it is ours, it lives in `public/`, it is reviewed
 * in the same pull requests as the app, and the identical file already runs
 * with full same-origin powers at https://riftn.com/trenchstar-game/. Denying it
 * in the frame denies it nothing it cannot already do one URL along — it only
 * decides whether the desk works.
 *
 * And the desk needs it. Its three monitors are the real Riftn pages, framed:
 * the feed, your profile, and the composer. `dehub.io` answers with
 * `X-Frame-Options: SAMEORIGIN`, which an opaque-origin parent can never
 * satisfy, so without this token all three refuse to load and the room is back
 * to painting a picture of the app instead of running it.
 *
 * This is the ONE game in this repository that gets it, and `src/test/arcade.test.ts` asserts
 * that. Anything vendored from outside stays on the baseline.
 */
export const FIRST_PARTY_SANDBOX = `${ARCADE_SANDBOX} allow-same-origin`;

/**
 * The sandbox for a game of ours that is hosted on a site of its own and needs
 * something a browser refuses to an opaque origin, such as the microphone.
 *
 * The flag gives the frame ITS origin back, never this app's, so it only holds
 * for an address that is not served from here. `src/test/arcade.test.ts` checks
 * that, and names the games.
 */
export const OWN_SITE_SANDBOX = `${ARCADE_SANDBOX} allow-same-origin`;

export const ARCADE_GAMES: ArcadeGame[] = [
  {
    slug: 'barca',
    creator: 'riftn',
    title: 'Barca',
    tagline: 'Rise to the top, one way or another.',
    description: 'Ride a bike, drive a car, walk or fly as a pigeon through all of Barcelona, street by street. An open city in 3D, for a strong gaming computer.',
    action: 'Play',
    art: '/arcade/barca-3.webp',
    artAlt: 'Comic book panels of Barcelona: a woman in a red gown and leather jacket, two gangsters, a couple on the beach, friends in an open-top car and a red supercar chased by police',
    credit: {
      name: 'Volta',
      author: 'Joan Cabezas and contributors',
      url: 'https://github.com/jcllobet/volta',
      licence: 'MIT',
      licenceFile: 'LICENSE-Barca',
    },
    // It shows its own title screen while the city loads.
    bootTauMs: 9000,
    hasOwnBootScreen: true,
    buildUrl: () => BARCA_URL,
    exitSource: 'barca',
    // Settings and progress: the frame has no storage of its own.
    saves: true,
    allow: 'pointer-lock; fullscreen; autoplay; gamepad',
    checkCapability: () => requireHardwareWebgl('Barca', true),
  },
  {
    slug: 'home-for-christmas',
    creator: 'riftn',
    title: 'Home for Christmas',
    tagline: 'Dodge owls and avalanches to get home.',
    description: 'Run, jump and glide through a snowy night as a squirrel mum. Dodge the owl, outrun the avalanche and catch your babies when they slip.',
    action: 'Play',
    art: '/arcade/home-for-christmas-2.webp',
    artAlt: 'A squirrel mum gliding through the snow with her babies on her back, a huge owl right behind her',
    credit: { name: 'Home for Christmas', author: 'Riftn', licence: 'Proprietary', licenceFile: 'LICENSE-HomeForChristmas' },
    // It draws its own loading bar and shows the controls on its title screen.
    bootTauMs: 6000,
    hasOwnBootScreen: true,
    buildUrl: () => '/home-for-christmas-game/index.html',
    exitSource: 'home-for-christmas-game',
    // The best distance: the frame has no storage of its own.
    saves: true,
    allow: 'fullscreen; autoplay; gamepad',
    checkCapability: () => requireHardwareWebgl('Home for Christmas', true),
  },
  {
    slug: 'last-chad-standing',
    creator: 'riftn',
    title: 'Last Chad Standing',
    tagline: 'A one of a kind fighting game.',
    description: 'Fight one on one, climb the ladder, or drop onto an island and be the last one standing. Nine fighters, each with their own moves, alone or online with up to sixteen people.',
    action: 'Play',
    art: '/arcade/last-chad-standing-3.webp',
    artAlt: 'The fighters of Last Chad Standing in the ring',
    credit: { name: 'Last Chad Standing', author: 'Riftn', licence: 'Proprietary', licenceFile: 'LICENSE-LastChadStanding' },
    // It draws its own loading screen and shows the controls as you play.
    bootTauMs: 12000,
    hasOwnBootScreen: true,
    buildUrl: () => LAST_CHAD_URL,
    exitSource: 'last-chad-standing',
    // Fighters to keep. Online they are all equally strong, so nobody can pay to win.
    store: true,
    // Talking to the people you fight, as in Smashed: its own site, never ours.
    allow: 'fullscreen; autoplay; gamepad; microphone',
    sandbox: OWN_SITE_SANDBOX,
    checkCapability: () => requireHardwareWebgl('Last Chad Standing', true),
  },
  {
    slug: 'smashed',
    creator: 'riftn',
    title: 'Smashed',
    tagline: 'Explosive, high-octane races.',
    description: 'Race with rockets, mines and flamethrowers, and shove your rivals off the road. Ten cars, sixteen weapons and five tracks, for one to four players.',
    action: 'Play',
    art: '/arcade/smashed-race.webp',
    artAlt: 'A red coupe and a yellow muscle car race around a mountain bend with a blue bus close behind',
    credit: { name: 'Smashed', author: 'Riftn', licence: 'Proprietary', licenceFile: 'LICENSE-Smashed' },
    // It draws its own loading bar and shows the controls in its menu.
    bootTauMs: 9000,
    hasOwnBootScreen: true,
    buildUrl: () => SMASHED_URL,
    exitSource: 'smashed',
    // The car, weapon and track you picked: the frame has no storage of its own.
    saves: true,
    // Talking to the people you race with. A frame with no origin of its own is
    // never given a microphone, so this one keeps the origin of its own site,
    // which is not ours: app storage and this page stay out of its reach.
    allow: 'fullscreen; autoplay; gamepad; microphone',
    sandbox: OWN_SITE_SANDBOX,
    checkCapability: () => requireHardwareWebgl('Smashed', true),
  },
  {
    slug: 'faultline',
    // Made by a community builder, so it sits on their shelf, not on Riftn Originals.
    creator: COCHRANIZ3R,
    title: 'Faultline',
    tagline: 'Drop crystals, set off chain reactions.',
    description: 'Steer falling crystal pairs, connect four of a colour, and set off chain reactions on a grid you can resize before each run.',
    action: 'Play',
    art: '/og/arcade-faultline.jpg',
    artAlt: 'Coloured crystal pairs on the Faultline playing field',
    credit: { name: 'Faultline', author: 'c0chraniz3r', url: 'https://git.riftn.com/RiftnApps/web', licence: 'MIT', licenceFile: 'LICENSE' },
    bootTauMs: 900,
    buildUrl: () => '/faultline-game/index.html',
    exitSource: 'faultline-game',
    allow: 'fullscreen; gamepad',
    checkCapability: () => ({ ok: true, reason: '', detail: '' }),
  },
  {
    slug: 'tide-crown',
    creator: ARNOUD,
    title: 'Tide Crown',
    tagline: 'Raise an island empire, rule the seas.',
    description: 'Raise cities, train knights and sail to the outer isles. Take on up to four computer rivals, share one screen with three friends, or draw your own map.',
    action: 'Play',
    art: '/arcade/tide-crown-2.jpg',
    artAlt: 'A castle and a knight on the Tide Crown isles, with a river running past to the sea',
    credit: { name: 'Tide Crown', author: 'arnoud', licence: 'Proprietary', licenceFile: 'LICENSE-TideCrown' },
    bootTauMs: 900,
    buildUrl: () => '/tide-crown-game/index.html',
    exitSource: 'tide-crown-game',
    saves: true,
    cup: true,
    manual: true,
    allow: 'fullscreen; gamepad',
    checkCapability: () => ({ ok: true, reason: '', detail: '' }),
  },
  {
    slug: 'gods-eye',
    get title() { return _translateCopy("copy.925917aad5b0", { defaultValue: "God's Eye" }); },
    get tagline() { return _translateCopy("copy.d81e05376674", { defaultValue: "Fly a living 3D Earth and find people." }); },
    get description() { return _translateCopy("copy.9cc9f71c23f2", { defaultValue: "Explore a live spatial-intelligence globe and, if you choose, place a deliberately approximate version of yourself among the Riftn community." }); },
    get action() { return _translateCopy("copy.c7dd40da23fc", { defaultValue: "Open the globe" }); },
    art: '/arcade/gods-eye.jpg',
    artVideo: '/arcade/gods-eye.mp4',
    get artAlt() { return _translateCopy("copy.5d75b8f91016", { defaultValue: "God's Eye View orbiting a live 3D globe through its spatial-intelligence displays" }); },
    credit: {
      name: "God's Eye View",
      url: 'https://github.com/bilawalsidhu/gods-eye-view',
      licence: 'MIT',
      licenceFile: 'LICENSE-GodsEyeView',
    },
    buildUrl: () => GODS_EYE_URL,
    bootTauMs: 8000,
    hasOwnBootScreen: true,
    exitSource: 'gods-eye-view',
    allow: 'fullscreen; autoplay; gamepad',
    checkCapability: () => requireHardwareWebgl(_translateCopy("copy.37be1c23c77c", { defaultValue: "The globe" }), true),
    socialPresence: true,
  },
  {
    slug: 'trenchstar',
    creator: 'riftn',
    get title() { return _translateCopy("copy.d9bac180ccc1", { defaultValue: "Chartopia" }); },
    brand: '/arcade/chartopia-brand-v1.webp',
    get tagline() { return _translateCopy("copy.52c873592957", { defaultValue: "Step inside the live markets in 3D." }); },
    get description() { return _translateCopy("copy.a61d44ba33d5", { defaultValue: "The mother of all arenas. Trade like a time traveller with dozens of screens. Enjoy live feeds from Binance, Dexscreener or any thing you want from videos, to browser tabs and all between." }); },
    get action() { return _translateCopy("copy.d8e27d2f63dc", { defaultValue: "Take the desk" }); },
    art: '/arcade/trenchstar-2.webp',
    artTitled: true,
    artAlt: 'A trader in a long black coat before a giant green bull and red bear made of chart light',
    credit: {
      name: 'Chartopia',
      url: 'https://riftn.com',
      licence: 'MIT',
      licenceFile: 'LICENSE-Trenchstar',
    },
    // No settings to pass: the room reads its own quality off the device and
    // degrades itself while running — bloom first, then the mirror floor — so
    // there is nothing useful to pin from out here.
    buildUrl: () => TRENCHSTAR_URL,
    // It draws its own boot readout with real stages (engine, markets, world,
    // paint) and its own percentage, so the host's modelled bar would only ever
    // sit on top of it. tau kept for the field's shape; nothing reads it while
    // the flag is set.
    bootTauMs: 9000,
    hasOwnBootScreen: true,
    exitSource: 'trenchstar',
    // Pointer lock is not requested: looking around is a drag, and the room is
    // full of screens you click. Fullscreen and autoplay are: the wall is worth
    // the whole viewport, and the soundboard is user-triggered audio.
    //
    // `xr-spatial-tracking` is what lets the room be entered in a headset, and
    // it is not optional. The feature's default allowlist is `self`, so without
    // this delegation `isSessionSupported('immersive-vr')` resolves FALSE in
    // this frame: the game hides its own VR button when that happens, so the
    // failure would look exactly like a machine with no headset rather than
    // like a withheld permission. It works standalone either way, which is
    // precisely what makes this cheap to miss.
    allow: 'fullscreen; autoplay; xr-spatial-tracking; microphone; gamepad',
    // Ours, in this repo, and the only frame that gets same-origin — the desk
    // monitors are the real Riftn pages and dehub.io answers SAMEORIGIN, which
    // an opaque parent can never satisfy. See FIRST_PARTY_SANDBOX.
    sandbox: FIRST_PARTY_SANDBOX,
    // WebGL2: the post chain runs a multisampled half-float render target,
    // which WebGL 1 cannot give it.
    checkCapability: () => requireHardwareWebgl(_translateCopy("copy.e28d5b82f51c", { defaultValue: "The floor" }), true),
  },
  {
    slug: 'street-slayer',
    creator: 'riftn',
    get title() { return _translateCopy("copy.71b386d38529", { defaultValue: "Street Slayer" }); },
    get tagline() { return _translateCopy("copy.883791f091e3", { defaultValue: "All-out brawls on neon streets." }); },
    get description() { return _translateCopy("copy.7a56c707abec", { defaultValue: "A side-scrolling beat ’em up down a neon-lit street: pick one of three fighters, then punch, kick and throw your way through everything the block sends at you." }); },
    get action() { return _translateCopy("copy.1ef142c8213e", { defaultValue: "Fight" }); },
    art: '/arcade/street-slayer-2.webp',
    artTitled: true,
    artAlt: 'Three street fighters taking on a gang in a rainy neon back street',
    credit: {
      name: 'Street Slayer',
      // No `url`: this one was commissioned rather than found. See the interface.
      author: 'Studio Shook Pixel',
      licence: 'Proprietary',
      licenceFile: 'LICENSE-StreetSlayer',
    },
    // Our own engine on the commissioned art and sound (packages/street-slayer).
    // It reads `mp` and `seed` from the URL once the host holds a co-op seat;
    // the original Construct 2 build stays at index.html.
    buildUrl: () => SLAYER_URL,
    bootTauMs: 3000,
    hasOwnBootScreen: true,
    exitSource: 'street-slayer',
    online: true,
    onlineKind: 'coop',
    allow: 'fullscreen; gamepad; autoplay',
    checkCapability: requireCanvas,
    /**
     * How far down the street, then how much health was left.
     *
     * Not "stages cleared", which is the metric the game looks like it has:
     * `number_of_complete_stages` is compared in six places in the delivered
     * build and incremented in none, so it is always 0 and a board built on it
     * would never have had a single row. What the runtime does report
     * truthfully is the camera across a street of known width, and
     * `life_of_p1`, which starts at 500 and is subtracted from by every hit.
     */
    leaderboard: {
      kind: 'run',
      valueLabelKey: 'arcade.streetSlayerBoardTitle',
      emptyLineKey: 'arcade.streetSlayerBoardEmpty',
      runSource: 'street-slayer',
    },
  },
  {
    slug: 'kings-gambit',
    slowHref: '/arcade/correspondence-chess',
    title: 'Crownfall',
    tagline: 'Ruthless 3D chess beneath an eclipse.',
    description: "Challenge a player online, face the computer or share the board with a friend. Based on King's Gambit, the open-source 3D chess game by Alex Nguyen.",
    get action() { return _translateCopy("copy.436e61016e26", { defaultValue: "Play" }); },
    art: '/arcade/crownfall.svg',
    artAlt: 'Two kings beneath a golden eclipse over the spires of Crownfall',
    credit: {
      name: "King's Gambit",
      author: 'Alex Nguyen',
      url: 'https://github.com/alexngdev99/rork-medieval-3d-chess',
      licence: 'MIT',
      licenceFile: 'LICENSE-KingsGambit',
    },
    buildUrl: () => CHESS_URL,
    bootTauMs: 6000,
    exitSource: 'chess-game',
    // Pointer lock is not requested: the board is driven by clicks and an orbit
    // drag, and grabbing the cursor would only make it harder to aim at a square.
    allow: 'fullscreen; autoplay; gamepad',
    // Crownfall also has a flat board when GPU rendering is unavailable.
    checkCapability: requireCanvas,
    /**
     * Elo, and only from online matches — the offline game is against an
     * engine, which is practice rather than a result.
     *
     * Nothing here is submitted or stored: `chess_ladder()` replays the
     * finished matches in order every time it is asked. See the migration for
     * why that is the right shape and why Elo rather than points.
     */
    leaderboard: {
      kind: 'ladder',
      valueLabelKey: 'arcade.kingsGambitBoardTitle',
      emptyLineKey: 'arcade.kingsGambitBoardEmpty',
    },
  },
  {
    slug: 'claude-of-duty',
    creator: 'riftn',
    get title() { return _translateCopy("copy.60b676c3ea06", { defaultValue: "Riftoff" }); },
    get tagline() { return _translateCopy("copy.10753f59abeb", { defaultValue: "Stalk a ruined city, hunt the machines." }); },
    get description() { return _translateCopy("copy.e54860d26fce", { defaultValue: "A first-person shooter in a city that nature took back. Sneak through tall grass, hunt walking machines in six solo modes, or play online with up to eight players." }); },
    get action() { return _translateCopy("copy.4c236daafb44", { defaultValue: "Deploy" }); },
    art: '/arcade/riftoff-4.webp',
    artTitled: true,
    // Read off the engine's own default bindings, not written from memory.
    get controls() {
      return [
      _translateCopy("copy.ff73efa451e4", { defaultValue: "Move with W, A, S, D or the arrow keys. Look and shoot with the mouse." }),
      _translateCopy("copy.909deb8242ec", { defaultValue: "Space jumps, Shift sprints and C crouches. Crouch in tall grass and the machines lose sight of you." }),
      _translateCopy("copy.d130c19891d4", { defaultValue: "E dodges, G throws a ticking bomb, V strikes by hand and R reloads." }),
      _translateCopy("copy.71bc3eefe48b", { defaultValue: "1 to 5 or Tab swap guns. F gives you adrenaline when it is charged. Escape pauses." }),
      _translateCopy("copy.ede9325a7987", { defaultValue: "On a phone, move with the stick on the left, drag to look around and tap the buttons on the right." }),
      ];
    },
    artAlt: 'A hooded hunter with a scoped rifle hiding in tall grass from a giant walking machine with one red eye',
    credit: {
      name: 'Claude of Duty',
      url: 'https://github.com/mshumer/Claude-of-Duty',
      licence: 'MIT',
      licenceFile: 'LICENSE-ClaudeOfDuty',
    },
    /**
     * `q=` picks the graphics preset. The game picks for itself when it is
     * absent, but only the page can see the graphics card's name.
     */
    buildUrl: () => {
      const sep = WAR_URL.includes('?') ? '&' : '?';
      const renderer = readRenderer();
      const cores = typeof navigator === 'undefined' ? 4 : navigator.hardwareConcurrency ?? 4;
      let q: string;
      // Touch devices get the phone tier: the low tier with a shorter shadow
      // range, which is most of what a mobile GPU spends the frame on.
      const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
      if (touch) q = 'phone';
      else if (isWeakHardware(renderer)) q = 'low';
      else if (cores <= 4) q = 'low';
      else if (cores <= 8) q = 'medium';
      // Unknown GPU lands on medium rather than high: guessing low costs some
      // fidelity, guessing high costs playability, and that is not symmetric.
      else q = renderer ? 'high' : 'medium';
      return `${WAR_URL}${sep}q=${q}`;
    },
    // The city and its shaders are built before the menu shows, so nothing has
    // to load during a match. The game has no loading screen of its own.
    bootTauMs: 22000,
    readySource: 'war-game',
    exitSource: 'war-game',
    online: true,
    // Settings and best scores.
    saves: true,
    allow: 'pointer-lock; fullscreen; gamepad; autoplay',
    checkCapability: () => requireHardwareWebgl(_translateCopy("copy.afb8a55cade5", { defaultValue: "The game" }), true),
  },
  {
    slug: 'jungle-trail',
    get title() { return _translateCopy("copy.b4c84bb16148", { defaultValue: "Jungle Trail" }); },
    get tagline() { return _translateCopy("copy.31d619c4fc45", { defaultValue: "Get lost in a wild, living rainforest." }); },
    get description() { return _translateCopy("copy.96b3207d2940", { defaultValue: "A first-person walk through a procedurally generated rainforest: a hundred thousand plants, weather and a day cycle, all grown on your machine as you arrive." }); },
    get action() { return _translateCopy("copy.9596e412512f", { defaultValue: "Walk in" }); },
    art: '/arcade/jungle-trail.webp',
    get artAlt() { return _translateCopy("copy.38d4c602d69c", { defaultValue: "A path through dense procedurally generated rainforest canopy in Jungle Trail" }); },
    credit: {
      name: 'Jungle Trail',
      url: 'https://github.com/StarKnightt/jungle-trail',
      licence: 'MIT',
      licenceFile: 'LICENSE-JungleTrail',
    },
    /**
     * Settings go in the HASH, not the query string — that is where this engine
     * reads them (`new URLSearchParams(location.hash.slice(1))`). `?tier=low`
     * is silently ignored, which is the kind of bug that looks like "the
     * quality setting does nothing".
     *
     * Pinning is a last resort: it also switches OFF the engine's own adaptive
     * downgrade, which is better than anything guessable from out here because
     * it watches real frame times. So pin only where the hardware is not in
     * doubt, and otherwise let the game open at `high` and find its own level.
     */
    buildUrl: () => (isWeakHardware() ? `${JUNGLE_URL}#tier=low` : JUNGLE_URL),
    // The world is built inside one synchronous constructor, so there is no
    // progress to report from inside — the vendored index.html posts `ready`
    // and nothing else, and this bar is modelled against a clock instead.
    bootTauMs: 14000,
    readySource: 'jungle-game',
    exitSource: 'jungle-game',
    allow: 'pointer-lock; fullscreen; autoplay; gamepad',
    // WebGL 1 is enough here: the engine targets r170 and does not require a
    // WebGL2 context.
    checkCapability: () => requireHardwareWebgl(_translateCopy("copy.dfead53d0c4f", { defaultValue: "The walk" }), false),
  },
];

/**
 * Games that play at `/arcade/<slug>` for anyone holding the link, and appear
 * nowhere else: not in the grid, the apps page, search, the sitemap or the
 * crawler copy, and the player serves them `noindex`. This is how a game is
 * tested in production before it is announced. Moving an entry up into
 * ARCADE_GAMES is the launch, and `src/test/arcade.test.ts` then holds it to
 * the full contract (crawler page, sitemap entry, grid link).
 */
export const UNLISTED_ARCADE_GAMES: ArcadeGame[] = [
  {
    slug: 'love-lock-bridge',
    title: 'Love Lock Bridge',
    tagline: 'Lock your love above the clouds.',
    description: 'A first-person walk across a gilded bridge through rose gardens, river mist and Paris terraces. Write a message, pick a spot on the railing and leave your lock.',
    action: 'Walk the bridge',
    art: '/arcade/love-lock-bridge.webp',
    artAlt: 'A gilded bridge lined with lanterns and pink roses, heading into soft pink clouds in Love Lock Bridge',
    credit: {
      name: 'Love Lock Bridge',
      author: 'Riftn',
      licence: 'Proprietary',
      licenceFile: 'LICENSE-LoveLockBridge',
    },
    buildUrl: () => LOVE_LOCK_URL,
    // One document with its textures inlined, so the frame's load event lands
    // once the scene is parsed; the engine itself comes from a CDN after that.
    bootTauMs: 6000,
    readySource: 'love-lock-bridge',
    exitSource: 'love-lock-bridge',
    allow: 'fullscreen; autoplay; gamepad',
    checkCapability: () => requireHardwareWebgl('The bridge', true),
    unlisted: true,
  },
];

export function getArcadeGame(slug: string | undefined): ArcadeGame | undefined {
  return [...ARCADE_GAMES, ...UNLISTED_ARCADE_GAMES].find((game) => game.slug === slug);
}
