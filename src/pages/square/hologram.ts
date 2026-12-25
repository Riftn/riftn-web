import * as T from 'three';

/**
 * A host as a giant made of light. The picture arrives as one ordinary video or
 * still: the person in colour on the left half, their cut-out on the right.
 */
const noise = `
  float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n1(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }`;
const TALL = 6.3, WIDE = TALL * 2 / 3, BASE = 0.55;

const person = (tint: string) => new T.ShaderMaterial({
  transparent: true, depthWrite: false, side: T.DoubleSide, premultipliedAlpha: true,
  blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendEquation: T.AddEquation,
  uniforms: { map: { value: null }, tint: { value: new T.Color(tint) }, time: { value: 0 }, power: { value: 0 }, relief: { value: 0 }, film: { value: 0 } },
  vertexShader: `
    uniform sampler2D map; uniform float relief; varying vec2 u; varying vec3 n, v;
    float solid(vec2 p) { return texture2D(map, vec2(.5 + clamp(p.x, .004, .996) * .5, clamp(p.y, .004, .996))).r; }
    void main() {
      u = uv; vec3 p = position;
      // The middle of a person stands further forward than the edge.
      float d = 0.; for (int i = 0; i < 8; i++) { float a = float(i) * .785; d += solid(uv + vec2(cos(a) * .09, sin(a) * .06)); }
      p += normal * relief * (d / 8. - .5);
      vec4 q = modelViewMatrix * vec4(p, 1.); v = normalize(-q.xyz); n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * q;
    }`,
  fragmentShader: `
    uniform sampler2D map; uniform vec3 tint; uniform float time, power, film; varying vec2 u; varying vec3 n, v; ${noise}
    // A still is turned into light values as it is read. A video is not, so that is done here.
    vec3 light(vec2 p) { vec3 c = texture2D(map, p).rgb; return film > .5 ? pow(c, vec3(2.2)) : c; }
    float who(vec2 p) { return p.x < .004 || p.x > .996 || p.y < 0. || p.y > .999 ? 0. : pow(light(vec2(.5 + p.x * .5, p.y)).r, .4545); }
    void main() {
      // A line slips now and then, never enough to hide the face.
      float slip = step(.985, h1(vec2(floor(u.y * 34.), floor(time * 9.)))) * step(.55, h1(vec2(floor(time * 2.3), 3.)));
      vec2 p = u + vec2(slip * .012, 0.); float m = smoothstep(.35, .75, who(p));
      vec3 c = light(vec2(clamp(p.x, .004, .996) * .5, clamp(p.y, .003, .997))); float l = dot(c, vec3(.25, .6, .15));
      // Feet and sides break into blocks of light, and so does the whole picture as it arrives.
      float e = clamp(min(min(u.x, 1. - u.x) / .06, u.y / .26), 0., 1.) * smoothstep(0., 1., power * 1.6 - u.y * .6);
      vec2 cell = floor(vec2(u.x * .667, u.y) * 64.); float bit = h1(cell + floor(time * 3. + h1(cell) * 3.) * .37), on = smoothstep(bit * .75, bit * .75 + .25, e);
      float scan = .86 + .14 * sin(u.y * 760. - time * 9.), sweep = exp(-pow((fract(time * .16) * 1.4 - .2 - u.y) * 16., 2.));
      vec2 r = vec2(.012, .008); float around = (who(p + vec2(r.x, 0.)) + who(p - vec2(r.x, 0.)) + who(p + vec2(0., r.y)) + who(p - vec2(0., r.y))) * .25, rim = m * smoothstep(.02, .6, 1. - around);
      c = pow(c, vec3(.82)); l = pow(l, .82);
      vec3 col = mix(c, tint * (l * 1.2 + .03), .2) * 1.45 * scan + tint * (rim * 1.1 + sweep * .14 + .045);
      if (!gl_FrontFacing) col = tint * (l * .5 + .05) * .5;
      float a = m * on; col += tint * (1. - on) * on * 3.;
      gl_FragColor = vec4(min(col, 2.4) * a, (gl_FrontFacing ? .97 : .4) * a);
      #include <colorspace_fragment>
    }`,
});

const beam = (tint: string) => new T.ShaderMaterial({
  transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
  uniforms: { tint: { value: new T.Color(tint) }, time: { value: 0 }, power: { value: 0 } },
  vertexShader: 'varying vec2 u; varying vec3 n, v; void main() { u = uv; vec4 q = modelViewMatrix * vec4(position, 1.); v = normalize(-q.xyz); n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * q; }',
  fragmentShader: `uniform vec3 tint; uniform float time, power; varying vec2 u; varying vec3 n, v; ${noise}
    void main() { float f = pow(abs(dot(normalize(n), v)), 1.6), ray = .45 + .85 * pow(n1(vec2(u.x * 90., time * .5)), 2.); gl_FragColor = vec4(tint * .3 * power * f * ray * pow(1. - u.y, 1.5), 1.); }`,
});

const specks = (tint: string, many: number) => {
  const spots = new Float32Array(many * 3), kinds = new Float32Array(many * 2);
  for (let i = 0; i < many; i++) {
    const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 2.2;
    spots.set([Math.cos(a) * r, Math.random() * 7, Math.sin(a) * r], i * 3); kinds.set([0.1 + Math.random() * 0.35, Math.random()], i * 2);
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.BufferAttribute(spots, 3)); shape.setAttribute('kind', new T.BufferAttribute(kinds, 2));
  const points = new T.Points(shape, new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { tint: { value: new T.Color(tint) }, time: { value: 0 }, power: { value: 0 }, size: { value: 14 } },
    vertexShader: `attribute vec2 kind; uniform float time, size, power; varying float a;
      void main() { vec3 p = position; p.y = mod(p.y + time * kind.x, 7.); a = power * (1. - p.y / 7.) * smoothstep(0., .1, p.y) * (.4 + .6 * sin(time * 3. + kind.y * 40.)); vec4 q = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q; gl_PointSize = max(1., size * (.5 + kind.y) / -q.z); }`,
    fragmentShader: 'uniform vec3 tint; varying float a; void main() { gl_FragColor = vec4(tint * 1.7 * max(a, 0.), 1.); }',
  }));
  points.frustumCulled = false; points.position.y = BASE; points.renderOrder = 5;
  return points;
};

export type Hologram = ReturnType<typeof hologram>;

export function hologram(stage: T.Object3D, tint: string, fine: boolean) {
  const root = new T.Group(); root.visible = false; stage.add(root);
  const flat = new T.PlaneGeometry(WIDE, TALL), deep = new T.PlaneGeometry(WIDE, TALL, fine ? 100 : 50, fine ? 150 : 75);
  const light = person(tint), body = new T.Mesh<T.PlaneGeometry, T.ShaderMaterial>(flat, light);
  body.position.y = BASE + 0.05 + TALL / 2; body.renderOrder = 4; body.frustumCulled = false;
  const ray = new T.Mesh(new T.CylinderGeometry(2.4, 1.45, 5.6, 48, 1, true), beam(tint)); ray.position.y = BASE + 2.85; ray.renderOrder = 3;
  const dust = specks(tint, fine ? 220 : 90);
  root.add(body, dust); stage.add(ray);
  const parts = [light, dust.material as T.ShaderMaterial];
  let still: T.Texture | null = null, stillId = '', video: T.VideoTexture | null = null, on = false, power = 0;
  const show = () => {
    const map = video ?? still;
    light.uniforms.map.value = map;
    body.geometry = video ? deep : flat; light.uniforms.relief.value = video ? 1.2 : 0; light.uniforms.film.value = video ? 1 : 0;
    body.visible = !!map;
  };
  return {
    root, ray,
    /** Someone is hosting here. The light comes on before their picture does. */
    set on(next: boolean) { on = next; if (!next) { stillId = ''; } },
    /** The latest still, for anyone without the moving picture. */
    async still(url: string) {
      if (url === stillId) return;
      stillId = url;
      const next = await new T.TextureLoader().setCrossOrigin('anonymous').loadAsync(url).catch(() => null);
      if (!next || stillId !== url) { next?.dispose(); return; }
      next.colorSpace = T.SRGBColorSpace; next.generateMipmaps = false; next.minFilter = T.LinearFilter;
      still?.dispose(); still = next; show();
    },
    /** The moving picture, or null to go back to stills. */
    video(element: HTMLVideoElement | null) {
      if (video?.image === element) return;
      video?.dispose(); video = null;
      if (element) { video = new T.VideoTexture(element); video.colorSpace = T.SRGBColorSpace; video.generateMipmaps = false; }
      show();
    },
    /** free: how much of the corner is still waiting for a host. Its light stands there either way. */
    tick(time: number, dt: number, pixels: number, free: number) {
      power += ((on ? 1 : 0) - power) * (1 - Math.exp(-2.4 * dt));
      root.visible = power > 0.01; ray.material.uniforms.time.value = time; ray.material.uniforms.power.value = Math.max(power, free * 0.42);
      if (!root.visible) { if (still && !on) { still.dispose(); still = null; show(); } return; }
      for (const { uniforms } of parts) { uniforms.time.value = time; uniforms.power.value = power; }
      (dust.material as T.ShaderMaterial).uniforms.size.value = pixels * 0.016;
    },
    dispose() { still?.dispose(); video?.dispose(); flat.dispose(); deep.dispose(); },
  };
}
