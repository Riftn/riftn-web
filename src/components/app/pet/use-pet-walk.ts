/**
 * Lets the pet on a live wander: out into the picture and back, further and
 * higher the more it has grown (see petStep). It stays at home while it is held,
 * talked to or asleep, and for anyone who asked for less motion.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useReducedMotion } from 'framer-motion';
import type { PetLook } from '@/lib/api/dehub/stream-pet';
import type { PetLegs } from './PetAlive';
import { petStep } from './pet-rigs';

/** Longest side of the pet on a live, by stage. */
const LIVE_SIZE = [56, 64, 78, 94, 110, 128];
/** The picture those sizes are for; a smaller one gets a smaller pet. */
const FULL_AREA = 380;
const EDGE = 8;
/** Seconds to walk back when it is called home. */
const HOME_IN = 0.45;

export const petLiveSize = (stage: number, scale = 1) => Math.round(LIVE_SIZE[stage] * scale);

/** The picture the pet is in: what the corner is placed against, or the whole page in OBS. */
function areaOf(el: Element): DOMRect {
  const corner = el.closest<HTMLElement>('[data-stream-pet-corner]');
  return corner?.offsetParent?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight);
}

/** How big to draw the pet in the picture it is in. */
export function usePetScale(): [RefObject<HTMLDivElement>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const measure = useCallback(() => {
    if (!ref.current) return;
    const area = areaOf(ref.current);
    const short = Math.min(area.width, area.height);
    if (short > 0) setScale(Math.max(0.6, Math.min(1, short / FULL_AREA)));
  }, []);
  // The corner is drawn once its pet has loaded, so look again after every draw.
  useLayoutEffect(measure);
  useEffect(() => {
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);
  return [ref, scale];
}

interface Walk {
  /** Moves the pet and what belongs to it along the ground. */
  place: RefObject<HTMLDivElement>;
  /** Lifts, leans and turns the pet itself. */
  body: RefObject<HTMLDivElement>;
  shadow: RefObject<HTMLSpanElement>;
  legs: RefObject<PetLegs>;
  /** Where it is right now, from home; it then counts as home (the hand holding it moves it instead). */
  settle: () => { x: number; y: number };
}

export function usePetWalk({ look, stage, asleep, hold }: { look: PetLook; stage: number; asleep: boolean; hold: boolean }): Walk {
  const place = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const shadow = useRef<HTMLSpanElement>(null);
  const legs = useRef<PetLegs>({ stride: 0, going: 0, turned: 1 });
  const reduceMotion = useReducedMotion();
  const held = useRef(hold);
  held.current = hold;
  /** Seconds into its walk, how much of the way home it has been called, and where that puts it. */
  const at = useRef({ clock: 0, home: 0, x: 0, y: 0 });

  useEffect(() => {
    const placeEl = place.current;
    const bodyEl = body.current;
    if (!placeEl || !bodyEl || asleep || reduceMotion) return;
    const s = at.current;
    s.clock = 0;
    let frame = 0;
    let last = performance.now();
    let room = { side: 0, up: 0, mirror: false };
    const measure = () => {
      const home = placeEl.parentElement!;
      const box = home.getBoundingClientRect();
      const area = areaOf(home);
      const zoom = home.offsetWidth ? box.width / home.offsetWidth : 1;
      const left = (box.left - area.left) / zoom;
      const right = (area.right - box.right) / zoom;
      room = { side: Math.max(left, right) - EDGE, up: Math.max(0, (box.top - area.top) / zoom - EDGE), mirror: right > left };
    };
    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      s.home = Math.max(0, Math.min(1, s.home + (held.current ? dt : -dt) / HOME_IN));
      if (s.home === 1) s.clock = 0;
      else if (!held.current) {
        if (s.clock === 0) measure();
        s.clock += dt;
      }
      const p = petStep(look, stage, s.clock, room.side);
      const away = 1 - s.home * s.home * (3 - 2 * s.home);
      const side = room.mirror ? -1 : 1;
      s.x = p.x * side * away;
      s.y = Math.max(p.y, -room.up) * away;
      const turned = (-p.dir * side - 1) * away + 1;
      placeEl.style.transform = `translate3d(${s.x.toFixed(1)}px, 0, 0)`;
      bodyEl.style.transform = `translate3d(0, ${s.y.toFixed(1)}px, 0) rotate(${(p.tilt * side * away).toFixed(2)}deg) scale(${legs.current.painted ? 1 : turned.toFixed(3)}, 1)`;
      Object.assign(legs.current, { stride: p.stride, going: p.going * away, turned });
      if (shadow.current) {
        const lift = Math.min(1, -s.y / 70);
        shadow.current.style.transform = `scale(${(1 - lift * 0.45).toFixed(3)})`;
        shadow.current.style.opacity = (1 - lift * 0.75).toFixed(3);
      }
    };
    frame = requestAnimationFrame(step);
    // Rooms change size (a phone turned, full screen), so every round starts with a new look.
    const rounds = window.setInterval(() => at.current.x === 0 && measure(), 2000);
    return () => {
      cancelAnimationFrame(frame);
      window.clearInterval(rounds);
      for (const el of [placeEl, bodyEl]) el.style.transform = '';
      Object.assign(legs.current, { stride: 0, going: 0, turned: 1 });
      Object.assign(s, { clock: 0, x: 0, y: 0 });
    };
  }, [look, stage, asleep, reduceMotion]);

  const settle = useCallback(() => {
    const { x, y } = at.current;
    Object.assign(at.current, { clock: 0, home: 1, x: 0, y: 0 });
    return { x, y };
  }, []);

  return { place, body, shadow, legs, settle };
}
