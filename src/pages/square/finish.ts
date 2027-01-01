import * as T from 'three';
import { fading } from './fading';
import { taken } from './files';

/**
 * What a film gets after the camera: bright things bleed into the air around
 * them, then the colours are developed. The scene is drawn into a picture that
 * can hold real brightness, so a lamp is a hundred times lighter than a wall.
 */
const flat = 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }';

const GLOW = 0.17;

export function finish(renderer: T.WebGLRenderer, { samples, bloom }: { samples: number; bloom: number }) {
  // Only the colours are read afterwards. Copying the depths out as well took a laptop longer than drawing the whole square.
  const picture = new T.WebGLRenderTarget(8, 8, { type: T.HalfFloatType, samples, stencilBuffer: true, depthBuffer: true, resolveDepthBuffer: false, resolveStencilBuffer: false });
  const shown = new T.WebGLRenderTarget(8, 8, { depthBuffer: false });
  const steps = Array.from({ length: bloom }, () => new T.WebGLRenderTarget(8, 8, { type: T.HalfFloatType, depthBuffer: false }));
  const sheet = new T.Mesh(new T.PlaneGeometry(2, 2)), stage = new T.Scene(), eye = new T.Camera(); sheet.frustumCulled = false; stage.add(sheet);
  const pass = (uniforms: Record<string, T.IUniform>, body: string, more: T.ShaderMaterialParameters = {}) => new T.ShaderMaterial({ uniforms, vertexShader: flat, fragmentShader: `varying vec2 u; ${body}`, depthTest: false, depthWrite: false, toneMapped: false, ...more });
  const shrink = pass({ from: { value: null }, px: { value: new T.Vector2() }, first: { value: 0 } }, `
    uniform sampler2D from; uniform vec2 px; uniform float first;
    vec3 take(vec2 o) { vec3 c = clamp(texture2D(from, u + o * px).rgb, 0., 24.); return first > .5 ? c / (1. + max(c.r, max(c.g, c.b)) * .25) : c; }
    void main() {
      vec3 c = take(vec2(0.)) * .25 + (take(vec2(-1.)) + take(vec2(1.)) + take(vec2(1., -1.)) + take(vec2(-1., 1.))) * .125 + (take(vec2(-2., 0.)) + take(vec2(2., 0.)) + take(vec2(0., 2.)) + take(vec2(0., -2.))) * .0625;
      if (first > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.35, 1.6, l) * .92 + .08; }
      gl_FragColor = vec4(c, 1.);
    }`);
  const spread = pass({ from: { value: null }, px: { value: new T.Vector2() }, share: { value: 1 } }, `
    uniform sampler2D from; uniform vec2 px; uniform float share;
    void main() { vec3 c = texture2D(from, u).rgb * 4.; for (int i = 0; i < 4; i++) { float a = float(i) * 1.5708; vec2 o = vec2(cos(a), sin(a)); c += texture2D(from, u + o * px).rgb * 2. + texture2D(from, u + (o + o.yx * vec2(-1., 1.)) * px).rgb; } gl_FragColor = vec4(c / 16. * share, 1.); }`,
  { blending: T.AdditiveBlending, transparent: true });
  const develop = pass({ from: { value: picture.texture }, haze: { value: steps[0]?.texture ?? null }, power: { value: bloom ? GLOW : 0 }, time: { value: 0 }, exposure: { value: 1.8 }, wide: { value: 1 }, warm: { value: 0 } }, `
    uniform sampler2D from, haze; uniform float power, time, exposure, wide, warm;
    float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    vec3 film(vec3 x) {
      // The curve of film stock: a soft toe, and highlights that lose their colour before they clip.
      const mat3 into = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777), back = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602);
      x = into * x; x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .432951) + .238081); return clamp(back * x, 0., 1.);
    }
    void main() {
      vec3 c = max(texture2D(from, u).rgb, 0.);
      if (power > 0.) c += texture2D(haze, u).rgb * power;
      vec2 q = (u - .5) * vec2(min(wide, 1.35), 1.); c *= exposure * (1. - .4 * smoothstep(.3, 1.1, length(q) * 1.15));
      c = film(c); float l = dot(c, vec3(.25, .65, .1));
      // Cool in the shadows, warm in the lights.
      c = mix(vec3(l), c, 1.14); c += (vec3(-.006, .0, .02) * (1. - smoothstep(0., .4, l)) + vec3(.018, .006, -.014) * smoothstep(.35, 1., l)); c = max(c, 0.);
      // The light in a doorway, between one place and the next.
      c = mix(c, vec3(1., .72, .4), warm);
      c = mix(c * 12.92, 1.055 * pow(c, vec3(.41667)) - .055, step(.0031308, c)); c += (h(gl_FragCoord.xy + fract(time) * 61.) - .5) / 90.; gl_FragColor = vec4(c, dot(c, vec3(.3, .59, .11)));
    }`);
  // A lit edge is a hundred times brighter than what is next to it, so it still comes out in steps. This follows each edge to its two ends and
  // moves the dot by as much as the edge has shifted there, never more than half a dot, so small letters stay sharp.
  const smooth = pass({ from: { value: shown.texture }, px: { value: new T.Vector2() } }, `
    uniform sampler2D from; uniform vec2 px; float at(vec2 p) { return texture2D(from, p).a; }
    void main() {
      vec4 m = texture2D(from, u), n = texture2D(from, u + vec2(0., px.y)), s = texture2D(from, u - vec2(0., px.y)), e = texture2D(from, u + vec2(px.x, 0.)), w = texture2D(from, u - vec2(px.x, 0.));
      float low = min(m.a, min(min(n.a, s.a), min(e.a, w.a))), high = max(m.a, max(max(n.a, s.a), max(e.a, w.a)));
      if (high - low < max(.05, high * .125)) { gl_FragColor = vec4(m.rgb + clamp((m.rgb - (n.rgb + s.rgb + e.rgb + w.rgb) * .25) * .45, -.05, .05), 1.); return; } // what is not an edge gets a touch crisper
      float ne = at(u + px), sw = at(u - px), nw = at(u + vec2(-px.x, px.y)), se = at(u + vec2(px.x, -px.y));
      bool level = abs(nw + sw - 2. * w.a) + 2. * abs(n.a + s.a - 2. * m.a) + abs(ne + se - 2. * e.a) >= abs(nw + ne - 2. * n.a) + 2. * abs(w.a + e.a - 2. * m.a) + abs(sw + se - 2. * s.a);
      float a = level ? s.a : w.a, b = level ? n.a : e.a; bool back = abs(a - m.a) >= abs(b - m.a); float side = back ? a : b, half_ = (side + m.a) * .5, steep = abs(side - m.a) * .25;
      vec2 over = (level ? vec2(0., px.y) : vec2(px.x, 0.)) * (back ? -1. : 1.), along = level ? vec2(px.x, 0.) : vec2(0., px.y), from_ = u + over * .5; float d1 = 1., d2 = 1., e1 = at(from_ - along) - half_, e2 = at(from_ + along) - half_, hop = 1.;
      for (int i = 0; i < 7; i++) { bool on1 = abs(e1) < steep, on2 = abs(e2) < steep; if (!on1 && !on2) break; hop = i < 2 ? 1.5 : i < 5 ? 2. : 5.; if (on1) { d1 += hop; e1 = at(from_ - along * d1) - half_; } if (on2) { d2 += hop; e2 = at(from_ + along * d2) - half_; } }
      bool shifted = ((d1 < d2 ? e1 : e2) < 0.) != (m.a < half_); gl_FragColor = vec4(texture2D(from, u + over * (shifted ? .5 - min(d1, d2) / (d1 + d2) : 0.)).rgb, 1.);
    }`);
  const draw = (material: T.ShaderMaterial, to: T.WebGLRenderTarget | null) => { sheet.material = material; renderer.setRenderTarget(to); renderer.render(stage, eye); };
  const size = new T.Vector2(), glow = fading(develop.uniforms.power as { value: number }, bloom ? GLOW : 0);
  return {
    picture, warm: develop.uniforms.warm as { value: number },
    render(scene: T.Scene, camera: T.Camera, time: number) {
      renderer.getDrawingBufferSize(size);
      if (picture.width !== size.x || picture.height !== size.y) {
        picture.setSize(size.x, size.y); shown.setSize(size.x, size.y); steps.forEach((step, i) => step.setSize(Math.max(2, size.x >> i + 1), Math.max(2, size.y >> i + 1)));
        develop.uniforms.wide.value = size.x / size.y; smooth.uniforms.px.value.set(1 / size.x, 1 / size.y);
      }
      const { autoClear } = renderer; renderer.setRenderTarget(picture); renderer.clear(); renderer.render(scene, camera);
      glow.step(time);
      if (develop.uniforms.power.value) {
        let from = picture; shrink.uniforms.first.value = 1;
        for (const step of steps) { shrink.uniforms.from.value = from.texture; shrink.uniforms.px.value.set(1 / from.width, 1 / from.height); draw(shrink, step); from = step; shrink.uniforms.first.value = 0; }
        renderer.autoClear = false;
        for (let i = steps.length - 1; i > 0; i--) { spread.uniforms.from.value = steps[i].texture; spread.uniforms.px.value.set(1 / steps[i].width, 1 / steps[i].height); spread.uniforms.share.value = 0.95; draw(spread, steps[i - 1]); }
        renderer.autoClear = autoClear;
      }
      develop.uniforms.time.value = time; draw(develop, shown); draw(smooth, null);
    },
    /** Lets the graphics card read every recipe, then draws everything once where nobody sees it, a few things at a time. All behind the loading picture, or the first seconds would stand still. next hears how far it is. */
    async ready(scene: T.Scene, camera: T.Camera, next: (share: number) => void) {
      const read = (what: T.Scene, eyes: T.Camera, to: T.WebGLRenderTarget | null) => { renderer.setRenderTarget(to); const done = renderer.compileAsync(what, eyes); renderer.setRenderTarget(null); return done; };
      const recipes = [read(scene, camera, picture)];
      for (const [material, to] of [[shrink, steps[0]], [spread, steps[0]], [develop, shown], [smooth, null]] as const) { sheet.material = material; recipes.push(read(stage, eye, to)); }
      await Promise.race([Promise.all(recipes), new Promise(done => setTimeout(done, 9000))]); next(0.5);
      const all = [...scene.children], some = 4, far = camera.clone(); far.layers.enableAll();
      for (let at = 0; at < all.length; at += some) {
        const was = all.map(each => each.visible), now = new Set(all.slice(at, at + some)), seen: [T.Object3D, boolean, boolean][] = [];
        all.forEach(each => { each.visible = now.has(each); if (each.visible) each.traverse(part => { seen.push([part, part.visible, part.frustumCulled]); part.visible = true; part.frustumCulled = false; }); });
        renderer.setRenderTarget(picture); renderer.render(scene, far); renderer.setRenderTarget(null);
        seen.forEach(([part, visible, culled]) => { part.visible = visible; part.frustumCulled = culled; }); all.forEach((each, i) => { each.visible = was[i]; });
        await taken(renderer); next(0.5 + 0.5 * at / all.length);
      }
    },
    shine: glow.set,
    dispose() { picture.dispose(); shown.dispose(); steps.forEach(step => step.dispose()); sheet.geometry.dispose(); for (const material of [shrink, spread, develop, smooth]) material.dispose(); },
  };
}
