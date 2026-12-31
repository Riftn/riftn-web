/** The night over the street: a galaxy, its dust and its stars. */
import * as THREE from 'three';
import { air, galaxyLine, horizon, moonlight, moonPosition, skyWidth } from './moonlight';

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
  // sky, moon and individual stars retain their full detail.
  const wide = lightMode ? 1024 : 2048;
  // The painted galaxy is a straight line on the entrance picture, so on the sky it is a circle round you.
  const span = skyWidth(small), m = entrance.elements;
  const toSky = new THREE.Matrix3().set(m[0], m[4], m[8], m[1], m[5], m[9], m[3], m[7], m[11]).invert();
  const along = (x: number) => new THREE.Vector3(2 * x / span, 1 - 2 * galaxyLine(x, small), 1).applyMatrix3(toSky).normalize();
  const pole = along(0).cross(along(small ? .2 : .5)).normalize();
  // That circle would set behind the trees, so past your right shoulder it bends to come down over the portal home.
  const shoulder = new THREE.Vector3(pole.y, -pole.x, 0).normalize(), high = small ? .6 : .52;
  if (shoulder.y < 0) shoulder.negate();
  const back = shoulder.clone().cross(new THREE.Vector3(0, Math.sin(high), Math.cos(high))).normalize();
  if (back.dot(pole) < 0) back.negate();
  const target = keep(new THREE.WebGLRenderTarget(wide, wide / 4, { depthBuffer: false, wrapS: THREE.RepeatWrapping }));
  const paint = new THREE.ShaderMaterial({
    uniforms: { pole: { value: pole }, back: { value: back } },
    depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */`
      varying vec2 at; uniform vec3 pole, back; ${NOISE}
      void main() {
        float turn = (at.x - .5) * 6.2831853, rise = at.y * 1.5707963;
        vec3 d = vec3(sin(turn) * cos(rise), sin(rise), -cos(turn) * cos(rise));
        // The same silver galaxy as over the town hall: a haze, a bright core on both sides of a dark rift.
        float off = mix(dot(d, pole), dot(d, back), smoothstep(-.3, .3, d.z)) + (noise(d * 9. + 7.) - .5) * .035 + (cloud(d * 22.) - .5) * .03;
        float haze = exp(-off * off * 190.), core = exp(-pow(abs(off) - .024, 2.) * 2600.), rift = exp(-off * off * 5200.);
        float knots = smoothstep(.3, .72, cloud(d * 13. + 3.)), fine = cloud(d * 46. + 11.);
        vec3 tint = mix(vec3(.13, .15, .42), vec3(.5, .32, .56), smoothstep(.4, .62, cloud(d * 6. + 53.)));
        vec3 sky = tint * (haze * .1 * (.4 + knots) + core * .75 * knots * fine);
        sky *= 1. - rift * .75;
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
  const { night } = moonlight(small);
  const moon = moonPosition(small);
  const texture = (canvas: HTMLCanvasElement) => {
    const map = keep(new THREE.CanvasTexture(canvas));
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  };
  const uniforms = {
    art: { value: target.texture }, starscape: { value: texture(night) },
    entrance: { value: entrance }, time,
  };
  const ramp = air.map(([, colour]) => { const { r, g, b } = new THREE.Color(colour).convertLinearToSRGB(); return `vec3(${[r, g, b].map((part) => part.toFixed(4))})`; });
  // Below the ground it is the same sky, lying in the puddles.
  const dome = new THREE.Mesh(keep(new THREE.SphereGeometry(100, 48, 32)), keep(new THREE.ShaderMaterial({
    side: THREE.BackSide, depthTest: false, depthWrite: false, uniforms,
    vertexShader: 'varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
      uniform sampler2D art, starscape;
      uniform mat4 entrance;
      uniform float time;
      varying vec3 way;
      /** The painted air at this height, whichever way you look. */
      vec3 air(float high) {
        vec4 clip = entrance * vec4(0., high, -sqrt(max(0., 1. - high * high)), 0.);
        float low = (.5 - clip.y / max(.001, clip.w) * .5) / ${horizon};
        vec3 tone = mix(${ramp[0]}, ${ramp[1]}, clamp(low / ${air[1][0]}, 0., 1.));
        tone = mix(tone, ${ramp[2]}, clamp((low - ${air[1][0]}) / ${(air[2][0] - air[1][0]).toFixed(3)}, 0., 1.));
        tone = mix(tone, ${ramp[3]}, clamp((low - ${air[2][0]}) / ${(1 - air[2][0]).toFixed(3)}, 0., 1.));
        // A grain finer than one step of colour, or the dark would show bands.
        tone += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
        return pow((max(tone, 0.) + .055) / 1.055, vec3(2.4));
      }
      void main() {
        vec3 d = normalize(way), light = textureGrad(art, vec2(atan(d.x, -d.z) / 6.2831853 + .5, clamp(asin(abs(d.y)) / 1.5707963, .001, .999)), vec2(0.), vec2(0.)).rgb;
        // Project by direction, never screen coordinates. Turning around leaves the moon above the square.
        vec4 clip = entrance * vec4(d.x, abs(d.y), d.z, 0.);
        vec2 uv = clip.xy / max(.001, clip.w) * .5 + .5;
        uv.y = 1. - (1. - uv.y) / ${horizon};
        // The picture melts into the same air on every side.
        float front = smoothstep(0., .24, min(uv.x, 1. - uv.x)) * smoothstep(0., .16, min(uv.y, 1. - uv.y)) * step(.01, clip.w);
        vec3 night = texture2D(starscape, uv).rgb;
        // A brief, fine trail high above the roofs, once or twice a minute.
        float t = mod(time + 21., 29.);
        vec2 p = uv - vec2(.74 - t * .23, .86 - t * .34);
        float tail = dot(p, normalize(vec2(.23, .34)));
        float width = abs(dot(p, normalize(vec2(.34, -.23))));
        night += vec3(.46, .64, .95) * (1. - smoothstep(.0, .0019, width))
          * (1. - smoothstep(.0, .11, abs(tail))) * step(0., tail)
          * smoothstep(0., .12, t) * (1. - smoothstep(.32, .62, t));
        gl_FragColor = vec4(mix(air(abs(d.y)) + light * light, night, front), 1.);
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
  const spot = new THREE.Vector3(), ahead = new THREE.Vector4(), most = small ? 4200 : 7000;
  // The entrance picture has thousands of its own, so the rest of the sky gets as many more.
  for (let i = 0; i < (lightMode ? most : most * 2); i++) {
    const lane = i % 2, angle = next() * Math.PI * 2, high = 0.02 + next() * 0.96, flat = Math.sqrt(1 - high * high);
    spot.set(Math.sin(angle) * flat, high, Math.cos(angle) * flat);
    const path = spot.z > 0 ? back : pole;
    if (lane) spot.addScaledVector(path, -spot.dot(path) + (next() + next() + next() - 1.5) * 0.16).normalize();
    if (spot.y < 0.02) continue;
    if (i >= most) {
      ahead.set(spot.x, spot.y, spot.z, 0).applyMatrix4(entrance);
      if (ahead.w > 0 && Math.abs(ahead.x / ahead.w) < .8 && ahead.y / ahead.w < .8) continue;
    }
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
