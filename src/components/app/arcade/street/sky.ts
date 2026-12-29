/** The night over the street: a galaxy, its dust and its stars. */
import * as THREE from 'three';
import { horizon, moonlight, moonPosition, skyWidth } from './moonlight';

type Keep = <T extends { dispose: () => void }>(thing: T) => T;

export const NOISE = /* glsl */`
  float hash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float cloud(vec3 p) { float sum = 0., size = .5; for (int i = 0; i < 7; i++) { sum += noise(p) * size; p = p * 2.03 + vec3(3.1, 1.7, 4.6); size *= .5; } return sum; }`;

/** Painted once by the card into a picture of the whole sky, so it costs nothing while you walk. */
export function heavens(renderer: THREE.WebGLRenderer, keep: Keep, small: boolean, entrance: THREE.Matrix4, time: { value: number }, lightMode = false) {
  // Only the distant colour behind the stars needs this texture. The entrance
  // sky, moon, drifting clouds and individual stars retain their full detail.
  const wide = lightMode ? 512 : small || window.innerWidth * window.devicePixelRatio <= 1440 ? 2048 : 4096;
  const target = keep(new THREE.WebGLRenderTarget(wide, wide / 4, { depthBuffer: false, wrapS: THREE.RepeatWrapping }));
  const paint = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */`
      varying vec2 at; ${NOISE}
      void main() {
        float turn = (at.x - .5) * 6.2831853, rise = at.y * 1.5707963;
        vec3 d = vec3(sin(turn) * cos(rise), sin(rise), -cos(turn) * cos(rise));
        // One galaxy leaning over the town hall, thin enough to stay a clear night.
        vec3 pole = normalize(vec3(-.7, .62, .28));
        float bend = (cloud(d * 1.6 + 7.) - .5) * .22, off = dot(d, pole) + bend;
        float band = exp(-off * off * 30.), heart = exp(-off * off * 210.);
        float fine = cloud(d * 11. + 3.), dust = smoothstep(.5, .66, cloud(d * 7. + 41.)) * exp(-off * off * 150.);
        float hue = smoothstep(.42, .6, cloud(d * 1.8 + 53.));
        vec3 sky = mix(vec3(.003, .0045, .018), vec3(.0008, .0014, .007), smoothstep(0., .6, d.y));
        sky += mix(vec3(.03, .09, .3), vec3(.13, .05, .32), hue) * band * .045;
        sky += mix(vec3(.5, .38, .62), vec3(.36, .46, .78), hue) * heart * (.35 + fine * .3) * .034;
        sky *= 1. - dust * .3;
        // Two small far nebulas for colour.
        float rose = exp(-pow(distance(d, normalize(vec3(-.42, .4, -1.))) * 7.5, 2.)), sea = exp(-pow(distance(d, normalize(vec3(.62, .5, -1.))) * 7., 2.));
        sky += vec3(.42, .07, .3) * rose * .012 + vec3(.03, .3, .42) * sea * .016;
        sky += vec3(.018, .011, .024) * exp(-d.y * 10.);
        // Stored as roots, or the darkest tones would show steps.
        gl_FragColor = vec4(sqrt(max(sky, 0.)) + (hash(vec3(gl_FragCoord.xy, 3.)) - .5) / 255., 1.);
      }`,
  });
  const sheet = new THREE.PlaneGeometry(2, 2), room = new THREE.Scene(), was = renderer.getRenderTarget();
  room.add(new THREE.Mesh(sheet, paint));
  renderer.setRenderTarget(target);
  renderer.render(room, new THREE.Camera());
  renderer.setRenderTarget(was);
  paint.dispose(); sheet.dispose();

  const sky = new THREE.Group();
  const { night, clouds } = moonlight(small);
  const moon = moonPosition(small), span = skyWidth(small);
  const texture = (canvas: HTMLCanvasElement) => {
    const map = keep(new THREE.CanvasTexture(canvas));
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  };
  const uniforms = {
    art: { value: target.texture }, starscape: { value: texture(night) }, veil: { value: texture(clouds) },
    entrance: { value: entrance }, time,
  };
  // Below the ground it is the same sky, lying in the puddles.
  const dome = new THREE.Mesh(keep(new THREE.SphereGeometry(100, 48, 32)), keep(new THREE.ShaderMaterial({
    side: THREE.BackSide, depthTest: false, depthWrite: false, uniforms,
    vertexShader: 'varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
      uniform sampler2D art, starscape, veil;
      uniform mat4 entrance;
      uniform float time;
      varying vec3 way;
      void main() {
        vec3 d = normalize(way), light = textureGrad(art, vec2(atan(d.x, -d.z) / 6.2831853 + .5, clamp(asin(abs(d.y)) / 1.5707963, .001, .999)), vec2(0.), vec2(0.)).rgb;
        // Project by direction, never screen coordinates. Turning around leaves the moon above the square.
        vec4 clip = entrance * vec4(d.x, abs(d.y), d.z, 0.);
        vec2 uv = clip.xy / max(.001, clip.w) * .5 + .5;
        uv.y = 1. - (1. - uv.y) / ${horizon};
        float edge = min(min(uv.x, 1. - uv.x), min(uv.y, 1. - uv.y));
        float front = smoothstep(0., .095, edge) * step(.01, clip.w);
        vec3 night = texture2D(starscape, uv).rgb;
        vec4 cloud = texture2D(veil, uv - vec2(.036 * sin(time * .135), 0.));
        night = mix(night, cloud.rgb, cloud.a);
        // A brief, fine trail high above the roofs, once or twice a minute.
        float t = mod(time + 21., 29.);
        vec2 p = uv - vec2(.74 - t * .23, .86 - t * .34);
        float tail = dot(p, normalize(vec2(.23, .34)));
        float width = abs(dot(p, normalize(vec2(.34, -.23))));
        night += vec3(.46, .64, .95) * (1. - smoothstep(.0, .0019, width))
          * (1. - smoothstep(.0, .11, abs(tail))) * step(0., tail)
          * smoothstep(0., .12, t) * (1. - smoothstep(.32, .62, t));
        gl_FragColor = vec4(mix(light * light, night, front), 1.);
        #include <colorspace_fragment>
      }`,
  })));
  dome.renderOrder = -3;
  dome.frustumCulled = false;

  const spots: number[] = [], tones: number[] = [], sizes: number[] = [];
  let seed = 911;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const kinds = [[1, .95, .86], [.74, .85, 1], [1, .8, .62], [.86, .8, 1]];
  // Half of them lie along the galaxy.
  const pole = new THREE.Vector3(-0.7, 0.62, 0.28).normalize(), spot = new THREE.Vector3();
  for (let i = 0; i < (small ? 4200 : 7000); i++) {
    const lane = i % 2, angle = next() * Math.PI * 2, high = 0.02 + next() * 0.96, flat = Math.sqrt(1 - high * high);
    spot.set(Math.sin(angle) * flat, high, Math.cos(angle) * flat);
    if (lane) spot.addScaledVector(pole, -spot.dot(pole) + (next() + next() + next() - 1.5) * 0.24).normalize();
    if (spot.y < 0.02) continue;
    const { x, y, z } = spot, rare = lane ? next() ** 22 : next() ** 7, kind = kinds[Math.floor(next() * 4)], faint = lane ? 0.5 : 1;
    for (const up of [1, -1]) {
      spots.push(x * 96, y * 96 * up, z * 96);
      tones.push(...kind.map((part) => part * (faint * (0.4 + next() * 0.7) + rare * 1.2)));
      sizes.push((lane ? .9 : 1.15) + rare * 3.8);
    }
  }
  const points = keep(new THREE.BufferGeometry());
  points.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  points.setAttribute('color', new THREE.Float32BufferAttribute(tones, 3));
  points.setAttribute('size', new THREE.Float32BufferAttribute(sizes, 1));
  const dots = { value: 1 };
  const stars = new THREE.Points(points, keep(new THREE.ShaderMaterial({
    // Not marked transparent, so they are drawn with the sky, before anything stands in front of them.
    depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, uniforms: { dots, time, entrance: uniforms.entrance },
    vertexShader: /* glsl */`
      attribute float size;
      uniform float dots, time;
      uniform mat4 entrance;
      varying vec3 tone;
      varying float big;
      void main() {
        vec4 clip = entrance * vec4(position.x, abs(position.y), position.z, 0.);
        vec2 uv = clip.xy / max(.001, clip.w) * .5 + .5;
        vec2 delta = uv - vec2(${.5 + moon.x / span}, ${1 - moon.y});
        delta.x *= ${span};
        float visible = smoothstep(${moon.r}, ${moon.r * 1.8}, length(delta));
        tone = color * visible * (.57 + .23 * sin(time * 1.6 + position.x * 32.));
        big = smoothstep(2., 4.5, size);
        gl_PointSize = size * dots;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 tone; varying float big;
      void main() {
        vec2 p = gl_PointCoord * 2. - 1.; float r = length(p);
        float light = mix(1. - smoothstep(.2, 1., r), exp(-r * 6.) * 1.5 + big * .5 * exp(-abs(p.x) * 16. - abs(p.y) * 3.) + big * .5 * exp(-abs(p.y) * 16. - abs(p.x) * 3.), big) * (1. - smoothstep(.75, 1., r));
        gl_FragColor = vec4(tone * light, 1.);
        #include <colorspace_fragment>
      }`,
  })));
  stars.renderOrder = -2;
  stars.frustumCulled = false;
  sky.add(dome, stars);
  sky.traverse((one) => { one.raycast = () => undefined; });
  return { sky, dots };
}
