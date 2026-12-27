import { BlogPost } from '@/types/blog';

export const claudeOfDutyHowToPlayPost: BlogPost = {
  id: 'claude-of-duty-how-to-play',
  slug: 'claude-of-duty-how-to-play',
  title: 'Riftoff: How to Play the Browser Shooter (Controls, Tips, FAQ)',
  excerpt: 'Riftoff is a free first-person shooter that runs in your browser and builds every model, texture and sound on your own machine. Here are the controls, the settings that matter and how to get it running smoothly.',
  content: `Riftoff is a free first-person shooter that plays in a browser tab. It ships no art at all: every model, texture, weapon and sound is generated in JavaScript on your machine while the level loads. No download, no install and no account.

**The short answer:** open [riftn.com/arcade/claude-of-duty](/arcade/claude-of-duty), press Deploy and wait for the level to build. Move with W, A, S and D, aim and shoot with the mouse, and press R to reload.

![First-person view down a weapon across the generated terrain of Riftoff](/arcade/riftoff.webp)

## How to start playing

1. **Open [the game page](/arcade/claude-of-duty)** in Chrome, Edge, Firefox or Safari, on a computer or a phone.
2. **Press Deploy.** A progress bar shows while the game builds its world. This takes from a few seconds to about a minute, depending on your hardware.
3. **Click into the game** so it can lock the mouse, then play. Press Escape to pause or leave.

The game picks a graphics preset for your hardware before it loads: low on weaker machines, medium or high on stronger ones. You can change it later in the settings.

## Controls

- **Move:** W, A, S, D or the arrow keys.
- **Look and shoot:** the mouse. Hold the right button to aim.
- **Jump, sprint, crouch:** Space, Shift and C. Press C while you sprint to slide.
- **Dash:** E. It refills after a moment.
- **Reload:** R.
- **Rift grenade:** G. It pulls enemies together before it goes off.
- **Melee:** V.
- **Overdrive:** F, once the meter is full.
- **Swap guns:** 1, 2 or Tab.
- **Pause:** Escape. The pause menu holds the settings and a way out.
- **On a phone:** the stick on the left moves you, dragging looks around, and every action has a button on the right.

## The five solo modes

- **Rift Survival:** hold the square against endless waves. Pick an upgrade after each one. The Warden, a boss, arrives on wave 5.
- **Strike:** three minutes to score as many points as you can.
- **Zone Control:** stand in the zone to score while it moves around the city.
- **Gun Game:** a new gun every two kills, and the last kill is by hand.
- **One Shot:** every hit kills, theirs too. You have three lives.

## Settings worth changing

Press Escape and open the settings:

- **Graphics Preset:** drop it one step if the game stutters.
- **Mouse Sensitivity:** lower it for steadier aim at range.
- **Field of View:** raise it to see more at the edges of the screen.
- **Invert Look:** for players who fly planes the other way.

## Tips to win more fights

- **Keep moving.** Slide, dash and jump between cover instead of standing still.
- **Aim for the head.** Headshots do far more damage.
- **Throw a rift grenade at a group.** It pulls them together first.
- **Use the portals and jump pads** to get behind a squad or out of trouble.
- **Save Overdrive** for the Warden or a crowded wave.

## Why the first load takes a while

Most games download their art. Riftoff builds it. The level, the weapons and the sounds are all made from code on your device while the progress bar runs. A stronger graphics card finishes faster.

## Frequently asked questions

### Is Riftoff free?

Yes. It is free to play on Riftn, with no account and nothing to install.

### Can I play Riftoff on a phone?

Yes. It plays on touchscreens with an on-screen stick for movement and a drag to look. A recent phone gives the smoothest game.

### Why is the screen black when it starts?

The game is still building its world. Wait for the progress bar to finish. If it stalls, lower the graphics preset or try another browser.

### Who made Riftoff?

Riftn built this version, on top of an open source engine released under the MIT licence on [GitHub](https://github.com/mshumer/Claude-of-Duty). It is part of the free [Arcade](/arcade).

### What other games can I play?

The Riftn Arcade has ten free browser games, including King's Gambit chess and the Street Slayer brawler. See [the best free browser games with no download](/guides/best-free-browser-games-no-download-2026).

Riftn is a social media protocol, and its Arcade is free for everyone. [Play Riftoff now](/arcade/claude-of-duty).`,
  bannerImage: '/media/claude-of-duty-how-to-play-card.jpg',
  bannerImageAlt: 'Riftoff: how to play the free browser shooter, with controls and tips',
  author: { name: 'Riftn Team' },
  publishedAt: '2026-11-24T19:00:00.000Z',
  updatedAt: '2026-12-27T09:00:00.000Z',
  tags: ['Riftoff', 'Browser Games', 'FPS', 'Riftn Arcade', 'Free Games'],
  readingTime: 4,
  featured: false,
  status: 'published',
  seoTitle: 'Riftoff: How to Play, Controls and Tips (Free Browser FPS)',
  seoDescription: 'How to play Riftoff, the free browser shooter: every control, the settings that matter, tips to win fights and why the first load takes a minute.',
};
