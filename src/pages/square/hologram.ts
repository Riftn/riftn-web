import * as T from 'three';

/**
 * A host as a giant made of light. The picture arrives as one ordinary video or
 * still: the person in colour on the left half, their cut-out on the right.
 */
const noise = `
  float sq(float x) { return x * x; } // pow() of less than nothing is a black hole on some cards
  float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n1(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }`;
/** Light you walk into thins out, or it would cover the whole screen. */
const near = 'float near() { return smoothstep(1., 3.2, 1. / gl_FragCoord.w); }';
const TALL = 6.3, WIDE = TALL * 2 / 3, BASE = 0.55;

const person = (tint: string) => new T.ShaderMaterial({
  transparent: true, depthWrite: false, side: T.DoubleSide, premultipliedAlpha: true,
  blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendEquation: T.AddEquation,
  uniforms: { map: { value: null }, tint: { value: new T.Color(tint) }, time: { value: 0 }, power: { value: 0 }, relief: { value: 0 }, film: { value: 0 }, loud: { value: 0 } },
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
    uniform sampler2D map; uniform vec3 tint; uniform float time, power, film, loud; varying vec2 u; varying vec3 n, v; ${noise} ${near}
    // A still is turned into light values as it is read. A video is not, so that is done here.
    vec3 light(vec2 p) { vec3 c = texture2D(map, p).rgb; return film > .5 ? pow(max(c, 0.), vec3(2.2)) : c; }
    float who(vec2 p) { return p.x < .004 || p.x > .996 || p.y < 0. || p.y > .999 ? 0. : pow(max(light(vec2(.5 + p.x * .5, p.y)).r, 0.), .4545); }
    void main() {
      // A line slips now and then, never enough to hide the face.
      float slip = step(.985, h1(vec2(floor(u.y * 34.), floor(time * 9.)))) * step(.55, h1(vec2(floor(time * 2.3), 3.)));
      vec2 p = u + vec2(slip * .012, 0.); float m = smoothstep(.35, .75, who(p));
      vec2 at = vec2(clamp(p.x, .008, .992) * .5, clamp(p.y, .005, .995)); vec3 c = light(at);
      // A small picture shown nine metres tall is soft, so its edges are drawn out again.
      vec2 t = vec2(.0016, .0021); vec3 round_ = (light(at + t) + light(at - t) + light(at + vec2(t.x, -t.y)) + light(at + vec2(-t.x, t.y))) * .25; c = max(c + clamp((c - round_) * 1.1, -.12, .12), 0.);
      float l = dot(c, vec3(.25, .6, .15));
      // Feet and sides break into blocks of light, and so does the whole picture as it arrives.
      float e = clamp(min(min(u.x, 1. - u.x) / mix(.15, .03, smoothstep(.3, .62, u.y)), u.y / .3), 0., 1.) * smoothstep(0., 1., power * 1.6 - u.y * .6);
      vec2 cell = floor(vec2(u.x * .667, u.y) * 104.); float bit = h1(cell + floor(time * 3. + h1(cell) * 3.) * .37), on = smoothstep(bit * .75, bit * .75 + .25, e);
      float fineness = 1. / (1. + sq(fwidth(u.y) * 330.)), scan = 1. - .16 * fineness * (.5 - .5 * sin(u.y * 900. - time * 9.)), sweep = exp(-sq((fract(time * .16) * 1.4 - .2 - u.y) * 16.));
      vec2 r = vec2(.012, .008); float around = (who(p + vec2(r.x, 0.)) + who(p - vec2(r.x, 0.)) + who(p + vec2(0., r.y)) + who(p - vec2(0., r.y))) * .25, rim = m * smoothstep(.02, .6, 1. - around);
      c = pow(c, vec3(.82)); l = pow(max(l, 0.), .82);
      vec3 col = mix(c, tint * (l * 1.2 + .03), .2) * 1.22 * scan + tint * (rim * (1.1 + loud * .9) + sweep * .14 + .045);
      // From behind there is no face to see: a body of light in the corner's own colour, brightest at the edge.
      if (!gl_FrontFacing) col = tint * (pow(l, .7) * .42 + .1 + rim * 1.5 + sweep * .3) * scan;
      float a = m * on; col += tint * (1. - on) * on * 3.;
      // The air beside them glows a little.
      float air = 0.; for (int i = 0; i < 8; i++) { float t = float(i) * .785 + .3; air += who(p + vec2(cos(t) * .05, sin(t) * .034) * (i % 2 == 0 ? 1. : .5)); }
      vec3 glow = tint * air * .125 * (1. - m) * (.5 + loud * .55) * smoothstep(0., .3, u.y) * smoothstep(0., .08, min(min(u.x, 1. - u.x), 1. - u.y)) * power;
      gl_FragColor = vec4(min(col, 2.4) * a + glow, (gl_FrontFacing ? .97 : .62) * a) * near();
      #include <colorspace_fragment>
    }`,
});

/** Only the far half is drawn, twice as bright: the same light for half the work, from outside and from within. */
const beam = () => new T.ShaderMaterial({
  transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.BackSide, uniforms: { time: { value: 0 } },
  vertexShader: 'attribute vec4 ink; varying vec4 c; varying vec2 u; varying vec3 n, v; void main() { u = uv; c = ink; mat4 at = modelViewMatrix * instanceMatrix; vec4 q = at * vec4(position, 1.); v = normalize(-q.xyz); n = normalize(mat3(at) * normal); gl_Position = projectionMatrix * q; }',
  fragmentShader: `uniform float time; varying vec4 c; varying vec2 u; varying vec3 n, v;
    void main() { float f = pow(abs(dot(normalize(n), v)), 1.6), up = max(1. - u.y, 0.), s = .5 + .5 * sin(u.x * 201.062 + time * .7) * sin(u.x * 119.381 - time * .45); gl_FragColor = vec4(c.rgb * .54 * c.a * f * (.5 + .55 * s * s) * up * sqrt(up), 1.); }`,
});

/** The moment someone steps up, seen from across the square. */
const arrival = (tint: string) => new T.ShaderMaterial({
  transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  uniforms: { tint: { value: new T.Color(tint) }, time: { value: 0 }, far: { value: 0 } },
  vertexShader: 'varying vec2 p; void main() { p = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform vec3 tint; uniform float time, far; varying vec2 p; ${noise}
    void main() {
      float d = length(p), edge = d - far, front = exp(-sq(edge * 34.)) + exp(-max(0., -edge) * 9.) * step(edge, 0.) * .3;
      vec2 cell = floor(p * 90.); float bits = step(.62, h1(cell + floor(time * 9.))) * exp(-sq((edge + .05) * 13.));
      gl_FragColor = vec4(tint * (front + bits * .8) * pow(max(1. - far, 0.), 1.3) * smoothstep(.2, .26, d) * (1. - smoothstep(.9, 1., d)) * 2.2, 1.);
    }`,
});

/** What waits at a free corner: a microphone, turning slowly, for whoever wants it. */
const waiting = () => new T.ShaderMaterial({
  transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { time: { value: 0 } },
  vertexShader: 'attribute vec4 ink; varying vec4 c; varying vec2 u; varying vec3 n, v; varying float y; void main() { u = uv; c = ink; y = position.y; mat4 at = modelViewMatrix * instanceMatrix; vec4 q = at * vec4(position, 1.); v = normalize(-q.xyz); n = normalize(mat3(at) * normal); gl_Position = projectionMatrix * q; }',
  fragmentShader: `uniform float time; varying vec4 c; varying vec2 u; varying vec3 n, v; varying float y; ${noise} ${near}
    void main() {
      float edge = pow(max(1. - abs(dot(normalize(n), normalize(v))), 0.), 2.2), head = step(.62, y), px = fwidth(y) * 60. + .001;
      // The head is a mesh of wires, the grip a few bright rings.
      vec2 g = abs(fract(vec2(u.x * 22. + y * 7., u.x * 22. - y * 7.)) - .5), w = fwidth(vec2(u.x * 22. + y * 7., u.x * 22. - y * 7.)); float wires = max(smoothstep(.1 + w.x, .1, g.x), smoothstep(.1 + w.y, .1, g.y)) / (1. + max(w.x, w.y) * 3.);
      float ring = smoothstep(.03, .0, abs(y - .56)) + smoothstep(.02, .0, abs(y + .1)) * .8 + smoothstep(.02, .0, abs(y + .95)) * .8;
      float scan = .8 + .2 * sin(y * 60. - time * 5.) / (1. + px), sweep = exp(-sq((fract(time * .13) * 3.4 - 1.7 - y) * 6.)), flick = .93 + .07 * h1(vec2(floor(time * 14.), 2.));
      gl_FragColor = vec4((c.rgb * (edge * 1.25 + head * wires * .5 + ring * .9 + sweep * .35 + .05) + vec3(.35) * edge * edge) * scan * flick * c.a * near(), 1.);
    }`,
});
const microphone = () => {
  const line: T.Vector2[] = [new T.Vector2(0.001, -1.3), new T.Vector2(0.13, -1.28), new T.Vector2(0.16, -1.2), new T.Vector2(0.17, -0.95), new T.Vector2(0.25, 0.36), new T.Vector2(0.27, 0.46), new T.Vector2(0.4, 0.52), new T.Vector2(0.44, 0.56), new T.Vector2(0.44, 0.62)];
  for (let i = 1; i <= 14; i++) { const a = -0.42 + i / 14 * (Math.PI / 2 + 0.42); line.push(new T.Vector2(Math.max(0.001, Math.cos(a) * 0.5), 0.84 + Math.sin(a) * 0.5)); }
  return new T.LatheGeometry(line, 40).rotateZ(-0.32);
};

/** The beams of all corners, and their microphones, each drawn in one go. */
export function signals(tints: string[]) {
  const batch = (geometry: T.BufferGeometry, material: T.ShaderMaterial) => {
    const ink = new T.InstancedBufferAttribute(new Float32Array(tints.length * 4), 4), mesh = new T.InstancedMesh(geometry, material, tints.length);
    tints.forEach((tint, i) => { const { r, g, b } = new T.Color(tint); ink.setXYZW(i, r, g, b, 0); });
    geometry.setAttribute('ink', ink); mesh.frustumCulled = false; mesh.renderOrder = 3;
    return { mesh, material, set(i: number, stage: T.Object3D, at: T.Matrix4, power: number) { mesh.setMatrixAt(i, power > 0.001 ? at.premultiply(stage.matrixWorld) : none); mesh.instanceMatrix.needsUpdate = true; ink.setW(i, power); ink.needsUpdate = true; } };
  };
  return { ray: batch(new T.CylinderGeometry(2.4, 1.45, 5.6, 48, 1, true), beam()), mic: batch(microphone(), waiting()) };
}
const none = new T.Matrix4().makeScale(0, 0, 0), at = new T.Matrix4(), place = new T.Vector3(), turn = new T.Quaternion(), grow = new T.Vector3(), UP = new T.Vector3(0, 1, 0);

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

export function hologram(stage: T.Object3D, tint: string, fine: boolean, { ray, mic }: ReturnType<typeof signals>, index: number) {
  stage.updateWorldMatrix(true, false);
  const root = new T.Group(); root.visible = false; stage.add(root);
  const flat = new T.PlaneGeometry(WIDE, TALL), deep = new T.PlaneGeometry(WIDE, TALL, fine ? 100 : 50, fine ? 150 : 75);
  const light = person(tint), body = new T.Mesh<T.PlaneGeometry, T.ShaderMaterial>(flat, light);
  body.position.y = BASE + 0.05 + TALL / 2; body.renderOrder = 4; body.frustumCulled = false;
  const dust = specks(tint, fine ? 220 : 90);
  root.add(body, dust);
  const parts = [light, dust.material as T.ShaderMaterial];
  // A ring runs out over the stones when someone steps up.
  const ring = new T.Mesh(new T.PlaneGeometry(1, 1), arrival(tint)); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; ring.renderOrder = 2; ring.visible = false; stage.add(ring);
  let still: T.Texture | null = null, stillId = '', video: T.Texture | null = null, own = false, drawn = 0, on = false, power = 0, lit = 0, since = 9, first = true;
  const show = () => {
    const map = video ?? still;
    light.uniforms.map.value = map;
    body.geometry = video ? deep : flat; light.uniforms.relief.value = video ? 1.2 : 0; light.uniforms.film.value = video && !own ? 1 : 0;
    body.visible = !!map;
  };
  return {
    root, ring,
    /** Someone is hosting here. The light comes on before their picture does. */
    set on(next: boolean) { if (next && !on && !first) since = 0; first = false; on = next; if (!next) { stillId = ''; } },
    /** The latest still, for anyone without the moving picture. */
    async still(url: string) {
      if (url === stillId) return;
      stillId = url;
      const next = await new T.TextureLoader().setCrossOrigin('anonymous').loadAsync(url).catch(() => null);
      if (!next || stillId !== url) { next?.dispose(); return; }
      next.colorSpace = T.SRGBColorSpace; next.generateMipmaps = false; next.minFilter = T.LinearFilter;
      still?.dispose(); still = next; show();
    },
    /** The moving picture, or null to go back to stills. A host's own comes straight from the canvas their camera is drawn on. */
    video(element: HTMLVideoElement | HTMLCanvasElement | null) {
      if (video?.image === element) return;
      video?.dispose(); video = null; own = element instanceof HTMLCanvasElement;
      if (element) { video = element instanceof HTMLCanvasElement ? new T.CanvasTexture(element) : new T.VideoTexture(element); video.colorSpace = T.SRGBColorSpace; video.generateMipmaps = false; video.minFilter = T.LinearFilter; }
      show();
    },
    /** free: how much of the corner is still waiting for a host. Its light stands there either way. over: the mouse is on its microphone. */
    tick(time: number, dt: number, pixels: number, free: number, loud: number, over: boolean) {
      lit += ((over ? 1 : 0) - lit) * (1 - Math.exp(-12 * dt));
      power += ((on ? 1 : 0) - power) * (1 - Math.exp(-2.4 * dt));
      mic.material.uniforms.time.value = ray.material.uniforms.time.value = time; mic.set(index, stage, at.compose(place.set(0, 2.95 + Math.sin(time * 0.8) * 0.07, 0), turn.setFromAxisAngle(UP, time * 0.5), grow.setScalar(1.36 + 0.14 * lit)), free > 0.02 ? free * (1 + 0.9 * lit) : 0);
      root.visible = power > 0.01; since += dt;
      const flash = Math.exp(-since * 1.7) * T.MathUtils.smoothstep(since, 0, 0.12); const tall = 1 + flash * 2.2; ray.set(index, stage, at.compose(place.set(0, BASE + 2.85 * tall, 0), turn.identity(), grow.set(1, tall, 1)), Math.max(power, free * 0.42) * (1 + loud * 0.4) + flash * 5);
      ring.visible = since < 2.4; ring.scale.setScalar(26); ring.material.uniforms.far.value = 1 - (1 - Math.min(1, since / 2.4)) ** 2.4; ring.material.uniforms.time.value = time;
      if (video && own && time - drawn > 0.04) { drawn = time; video.needsUpdate = true; }
      if (!root.visible) { if (still && !on) { still.dispose(); still = null; show(); } return; }
      light.uniforms.loud.value = loud;
      for (const { uniforms } of parts) { uniforms.time.value = time; uniforms.power.value = power; }
      (dust.material as T.ShaderMaterial).uniforms.size.value = pixels * 0.016;
    },
    dispose() { still?.dispose(); video?.dispose(); flat.dispose(); deep.dispose(); ring.geometry.dispose(); },
  };
}
