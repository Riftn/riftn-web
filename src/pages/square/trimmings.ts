import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ground } from './ground';

/** Bulbs on a wire from lamp to lamp, all the way round the edge. */
export function strings(lamps: [number, number][], rise: (x: number, z: number) => number, time: { value: number }) {
  const wire: number[] = [], spots: number[] = [], edge = lamps.filter(([x, z]) => rise(x, z) > 0);
  const turn = ([x, z]: [number, number]) => Math.atan2(x, z - ground.z); edge.sort((a, b) => turn(a) - turn(b));
  edge.forEach((from, i) => {
    const to = edge[(i + 1) % edge.length], long = Math.hypot(to[0] - from[0], to[1] - from[1]); if (long > 18) return;
    const many = Math.round(long / 0.62), hang = (t: number) => [from[0] + (to[0] - from[0]) * t, 3.72 + rise(...from) - Math.sin(Math.PI * t) ** 0.9 * 0.85, from[1] + (to[1] - from[1]) * t];
    for (let k = 0; k < many; k++) { wire.push(...hang(k / many), ...hang((k + 1) / many)); if (k) { const [x, y, z] = hang(k / many); spots.push(x, y - 0.07, z); } }
  });
  const line = new T.LineSegments(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(wire, 3)), new T.LineBasicMaterial({ color: '#0b0c12' }));
  const lit = new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(spots, 3)), new T.ShaderMaterial({
    uniforms: { time }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `uniform float time; varying vec3 c; void main() {
      vec4 q = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * q; float r = projectionMatrix[1][1] * 190. / -q.z; gl_PointSize = clamp(r, 3., 46.);
      c = vec3(1., .66, .32) * 7. * min(1., r / 4.) * (.9 + .1 * sin(time * 1.7 + position.x * 9. + position.z * 5.)); }`,
    fragmentShader: 'varying vec3 c; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c * (exp(-d * d * 20.) + .05 * max(0., 1. - d) * max(0., 1. - d)), 1.); }',
  }));
  line.frustumCulled = lit.frustumCulled = false; lit.renderOrder = 7;
  return [line, lit];
}

/** Two flags at the foot of the stairs. */
export function flags(time: { value: number }, z: number) {
  const art = document.createElement('canvas'); art.width = 512; art.height = 320; const pen = art.getContext('2d')!, map = new T.CanvasTexture(art); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
  const sky = pen.createLinearGradient(0, 0, 512, 320); sky.addColorStop(0, '#1b2f7d'); sky.addColorStop(1, '#101c52'); pen.fillStyle = sky; pen.fillRect(0, 0, 512, 320); pen.fillStyle = '#e9c36b'; pen.fillRect(0, 0, 512, 14); pen.fillRect(0, 306, 512, 14);
  const mark = new Image(); mark.onload = () => { const wide = 300, high = wide * mark.height / mark.width; pen.drawImage(mark, 256 - wide / 2, 160 - high / 2, wide, high); map.needsUpdate = true; }; mark.src = '/brand-kit/brand/riftn-logo-white.png';
  const cloth = new T.ShaderMaterial({
    uniforms: { time, map: { value: map } }, side: T.DoubleSide,
    vertexShader: `uniform float time; varying vec2 u; varying vec3 n; void main() {
      mat4 at = modelMatrix * instanceMatrix; u = uv; vec3 p = position; float k = uv.x, a = k * 7. - time * 3.1 + p.y * .7 + at[3].x, b = k * 12.6 - time * 4.7;
      p.z += k * (.26 * sin(a) + .07 * sin(b)); p.y -= k * k * .34; p.x -= k * k * .12; float lean = k * (.26 * 7. * cos(a) + .07 * 12.6 * cos(b)) / 2.7;
      n = normalize(mat3(at) * vec3(-lean, .12, 1.)); gl_Position = projectionMatrix * viewMatrix * at * vec4(p, 1.); }`,
    fragmentShader: `uniform sampler2D map; varying vec2 u; varying vec3 n; void main() {
      vec3 m = normalize(n); if (!gl_FrontFacing) m = -m; vec2 at = gl_FrontFacing ? u : vec2(1. - u.x, u.y);
      vec3 light = vec3(.3, .27, .34) + vec3(1., .6, .3) * (.75 * max(dot(m, normalize(vec3(.5, -.3, .8))), 0.) + .25) + vec3(.9, .42, .3) * .5 * max(dot(m, normalize(vec3(-.4, .3, -.9))), 0.);
      gl_FragColor = vec4(texture2D(map, at).rgb * light * 1.5, 1.); }`,
  });
  const both = new T.Group(), sides = [-14.9, 14.9], sheet = new T.InstancedMesh(new T.PlaneGeometry(2.7, 1.7, 28, 6).translate(1.35, 0, 0), cloth, 2);
  sides.forEach((x, i) => sheet.setMatrixAt(i, new T.Matrix4().makeRotationY(-0.22).setPosition(x + 0.05, 8.1, z)));
  const painted = (shape: T.BufferGeometry, ...color: [number, number, number]) => shape.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: shape.attributes.position.count }, () => color).flat(), 3));
  const poles = mergeGeometries(sides.flatMap(x => [painted(new T.CylinderGeometry(0.045, 0.075, 9, 10).translate(x, 4.6, z), 0.13, 0.115, 0.11), painted(new T.SphereGeometry(0.13, 14, 10).translate(x, 9.18, z), 0.75, 0.5, 0.2)]));
  both.add(sheet, new T.Mesh(poles, new T.MeshBasicMaterial({ vertexColors: true })));
  return both;
}
