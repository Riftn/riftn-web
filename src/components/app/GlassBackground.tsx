import { useEffect, useRef } from 'react';
import { isBackgroundPaused, subscribeBackgroundPaused } from '@/lib/background-gate';
import { cancelFrame, createFrameThrottle } from '@/lib/raf-throttle';
import { POOL_LIGHT_FRAGMENT, POOL_LIGHT_VERTEX, poolLightSpeed } from '@/lib/glass-pool-light';

/**
 * Glass: rippling pool light under thin clear glass.
 *
 * A small shader draws the light at half resolution (it is soft, so nobody can
 * tell) and the canvas is screened over the theme's deep water gradient. The
 * light drifts on its own, ripples faster while the page scrolls, slides a
 * little with the scroll, and leans toward the pointer or the phone's tilt.
 *
 * Only the newest mounted copy animates (the desktop Shorts viewer mounts a
 * second one over the app's), and it stops when the tab is hidden or a page
 * covers the canvas. Reduced motion gets one still frame. Without WebGL the
 * gradient alone shows.
 */
const live: symbol[] = [];
const liveListeners = new Set<() => void>();
const notifyLive = () => liveListeners.forEach(fn => fn());

export function GlassBackground() {
  const ref = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const root = ref.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;
    const me = Symbol('glass');
    live.push(me);
    notifyLive();

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const wide = window.matchMedia('(min-width: 900px)');
    let gl: WebGLRenderingContext | null = null;
    let uniforms: Record<'time' | 'offset' | 'aspect' | 'zoom' | 'gain' | 'accent', WebGLUniformLocation | null> | null = null;
    let frame = 0;
    let last = 0;
    let drawnAt = 0;
    const throttle = createFrameThrottle(30);
    // Water clock, smoothed scroll speed and the light's lean.
    let time = 12;
    let speed = 0;
    let scrollTravel = 0;
    let lastScrollAt = -1e9;
    let pending = 0;
    let leanX = 0, leanY = 0, wantX = 0, wantY = 0;
    let accent: [number, number, number] = [.24, .87, .82];

    const readAccent = () => {
      canvas.style.color = 'var(--tint-accent)';
      const match = getComputedStyle(canvas).color.match(/[\d.]+/g);
      if (match && match.length >= 3) accent = [+match[0] / 255, +match[1] / 255, +match[2] / 255];
    };

    const compile = (context: WebGLRenderingContext, type: number, source: string) => {
      const shader = context.createShader(type);
      if (!shader) return null;
      context.shaderSource(shader, source);
      context.compileShader(shader);
      return context.getShaderParameter(shader, context.COMPILE_STATUS) ? shader : null;
    };
    const setup = () => {
      gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: false });
      if (!gl) return false;
      const vertex = compile(gl, gl.VERTEX_SHADER, POOL_LIGHT_VERTEX);
      const fragment = compile(gl, gl.FRAGMENT_SHADER, POOL_LIGHT_FRAGMENT);
      const program = gl.createProgram();
      if (!vertex || !fragment || !program) { gl = null; return false; }
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl = null; return false; }
      gl.useProgram(program);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const position = gl.getAttribLocation(program, 'position');
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
      uniforms = {
        time: gl.getUniformLocation(program, 'time'),
        offset: gl.getUniformLocation(program, 'offset'),
        aspect: gl.getUniformLocation(program, 'aspect'),
        zoom: gl.getUniformLocation(program, 'zoom'),
        gain: gl.getUniformLocation(program, 'gain'),
        accent: gl.getUniformLocation(program, 'accent'),
      };
      return true;
    };

    const fit = () => {
      if (!gl) return;
      // Half a CSS pixel per pixel, and never more than ~0.4 MP on huge screens.
      const width = canvas.clientWidth, height = canvas.clientHeight;
      const scale = Math.min(.5, Math.sqrt(400_000 / Math.max(1, width * height)));
      const w = Math.max(2, Math.round(width * scale)), h = Math.max(2, Math.round(height * scale));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
    };
    const draw = () => {
      if (!gl || !uniforms) return;
      fit();
      const big = wide.matches;
      gl.uniform1f(uniforms.time, time * .55);
      gl.uniform2f(uniforms.offset, leanX * .03, scrollTravel * .00042 + leanY * .02);
      gl.uniform1f(uniforms.aspect, canvas.width / canvas.height);
      gl.uniform1f(uniforms.zoom, big ? 1.75 : 1.15);
      gl.uniform1f(uniforms.gain, big ? .62 : 1);
      gl.uniform3f(uniforms.accent, accent[0], accent[1], accent[2]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!drawnAt) root.dataset.lit = 'true';
      drawnAt = performance.now();
    };

    const active = () => !document.hidden && !isBackgroundPaused() && !reduced.matches && live[live.length - 1] === me;
    const tick = (now: number) => {
      frame = 0;
      if (!active() || !gl) return;
      const dt = Math.min(.1, (now - (last || now)) / 1000);
      last = now;
      speed += (pending / Math.max(dt, 1 / 120) - speed) * Math.min(1, dt * 8);
      scrollTravel += pending;
      pending = 0;
      time += dt * poolLightSpeed(speed);
      if (time > 4000) time -= 3600;
      leanX += (wantX - leanX) * Math.min(1, dt * 4);
      leanY += (wantY - leanY) * Math.min(1, dt * 4);
      // 30 frames a second while calm; every frame while the page moves, so
      // the water keeps up with the scroll.
      const calm = now - lastScrollAt >= 400;
      const due = throttle(now);
      if (due || !calm) draw();
      frame = calm ? throttle.next(tick) : requestAnimationFrame(tick);
    };
    const sync = () => {
      const on = active();
      root.dataset.paused = String(!on);
      if (on && !frame) { last = 0; frame = requestAnimationFrame(tick); }
      if (!on && frame) { cancelFrame(frame); frame = 0; }
      if (!on && gl && !drawnAt) draw();
    };

    const scrollTops = new WeakMap<EventTarget, number>();
    const onScroll = (event: Event) => {
      const target = event.target === document ? document.scrollingElement ?? document.documentElement : event.target as Element;
      if (!(target instanceof Element)) return;
      const top = target.scrollTop;
      const before = scrollTops.get(target);
      scrollTops.set(target, top);
      if (before === undefined) return;
      pending += top - before;
      lastScrollAt = performance.now();
    };
    const onPointer = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      wantX = (event.clientX / window.innerWidth - .5) * 2;
      wantY = (event.clientY / window.innerHeight - .5) * 2;
    };
    const onTilt = (event: DeviceOrientationEvent) => {
      if (event.gamma == null || event.beta == null) return;
      wantX = Math.max(-1, Math.min(1, event.gamma / 30));
      wantY = Math.max(-1, Math.min(1, (event.beta - 45) / 30));
    };
    const onLost = (event: Event) => { event.preventDefault(); if (frame) cancelFrame(frame); frame = 0; gl = null; uniforms = null; };
    const onRestored = () => { if (setup()) { drawnAt = 0; draw(); sync(); } };
    const onResize = () => { if (gl) draw(); };

    readAccent();
    if (setup()) draw();
    const colourObserver = new MutationObserver(() => { readAccent(); if (gl && !frame) draw(); });
    colourObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'data-theme'] });
    const unsubscribe = subscribeBackgroundPaused(sync);
    liveListeners.add(sync);
    document.addEventListener('visibilitychange', sync);
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    document.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('deviceorientation', onTilt, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    reduced.addEventListener('change', sync);
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);
    sync();
    return () => {
      live.splice(live.indexOf(me), 1);
      liveListeners.delete(sync);
      notifyLive();
      unsubscribe();
      if (frame) cancelFrame(frame);
      colourObserver.disconnect();
      document.removeEventListener('visibilitychange', sync);
      document.removeEventListener('scroll', onScroll, { capture: true });
      document.removeEventListener('pointermove', onPointer);
      window.removeEventListener('deviceorientation', onTilt);
      window.removeEventListener('resize', onResize);
      reduced.removeEventListener('change', sync);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, []);
  return <div ref={ref} data-glass-background data-glass-pool aria-hidden="true">
    <canvas ref={canvasRef} data-glass-pool-light />
  </div>;
}
