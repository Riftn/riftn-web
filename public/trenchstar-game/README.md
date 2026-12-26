# TRENCHSTAR — vendored arcade build

Upstream: `Downloads/claude/trenchstar`, commit `aeaacd9`.
Engine: three.js r180, vendored under `vendor/three/`. No build step — the entry
is `index.html` with an importmap, the same shape as Jungle Trail.

## What differs from upstream

- `window.TRENCHSTAR_ASSETS` is `''`. Upstream points it at an R2 bucket; in a
  sandboxed frame the origin is opaque, and the bucket answers `Origin: null`
  with no `Access-Control-Allow-Origin`, so every model would fail. Everything
  is vendored beside this file instead and nothing crosses an origin.
- Two characters, not three. Fat Chad's mesh is 27 MB even with 128px textures —
  the weight is geometry, and geometry cannot be decimated without unbinding the
  skin from the rig. That is over Cloudflare's 20 MiB per-asset limit.
- Lady Luck's own walk clip is not here. It was a 19 MB Mixamo "With Skin"
  download, whose duplicate character mesh is discarded on load anyway; she
  borrows the donor rig's walk, which is what the other characters already did.

## Live data

Binance (`data-api.binance.vision`, `fapi.binance.com`) and DexScreener, all of
which answer `Access-Control-Allow-Origin: *` — verified from `Origin: null`,
which is what this frame sends. There is no key and no account: if a feed is
unreachable the room falls back to its own simulation and says `SIM` on the
affected panels.

## Exit

`window.parent.postMessage({source:'trenchstar',type:'exit'},'*')`, from the
✕ EXIT button, which only renders when framed.

## VR (Quest, Pico, Vision Pro, PC headsets)

The **◉ VR** button shows only when the browser says it can run immersive VR; `vr.js` is fetched only then.

- **Controllers:** left stick walks (where you look), right stick turns (snap 30°, snap 45° or smooth), right stick forward aims a teleport, trigger on the floor jumps there, trigger on a screen walks you up to it, X / Y / B opens the menu.
- **Hands and Vision Pro (look and pinch):** pinch the floor to jump, pinch a screen to walk up to it, pinch the **Menu** tab that floats below your view.
- **Menu (in the headset):** join or leave the online floor, emotes, moving mode, turning mode, tunnel view, seated mode, recentre, exit. Saved in `localStorage` `chartopia.vr`.
- **Online:** in a lobby your avatar follows your head, so others see you walk and emote; you come out of VR in your body where you stood.
- **Comfort and speed:** tunnel view while the stick moves you, a short fade on every jump, 72 Hz, foveation on, no bloom / mirror floor / shadow maps in the headset.
- **Testing without a headset:** inject the `iwer` package (Meta's WebXR emulator) into the page with `installRuntime({ forceInstall: true })`, then drive `controllers` / `hands` from Playwright.

## Avatars

New characters start with a bare anime base. Older saved looks are mapped to
the shared anime kit in `avatars/anime.glb`. Hair, clothing and accessories
are assembled once in the bind pose. Faces use a canvas texture.

- The moves in the kits are KayKit Character Animations by Kay Lousberg (CC0).
- A look is a handful of small numbers in `localStorage` `chartopia.look`; the
  online floor sends it as is (the server keeps any short key with a small int).
