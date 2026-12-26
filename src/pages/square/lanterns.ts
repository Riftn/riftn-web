import * as T from 'three';
import { ground } from './ground';

/**
 * Paper lanterns, let go somewhere behind the trees. They climb over the
 * square and out of sight, and the wet stones show them again. One draw.
 */
export function lanterns(time: { value: number }, high: { value: number }, many: number) {
  const from = new Float32Array(many * 3), kind = new Float32Array(many * 3), shape = new T.BufferGeometry();
  for (let i = 0; i < many; i++) {
    // Most go up from beyond the trees, a few dozen friends at a time, and some come right across.
    const across = i % 6 === 0, group = i % 7, a = across ? i * 2.39996 : 2.1 + group * 0.62 + (Math.random() - 0.5) * 0.5, out = across ? 0.6 + Math.random() * 0.6 : 1.7 + Math.random() * 1.2;
    from.set([Math.sin(a) * ground.rx * out, 0, ground.z + Math.cos(a) * ground.rz * out], i * 3); kind.set([group / 7 + Math.random() ** 2 * 0.34, Math.random(), across ? 1 : 0], i * 3);
  }
  shape.setAttribute('position', new T.BufferAttribute(from, 3)); shape.setAttribute('kind', new T.BufferAttribute(kind, 3));
  const points = new T.Points(shape, new T.ShaderMaterial({
    uniforms: { time, high }, transparent: true, depthWrite: false, premultipliedAlpha: true,
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendEquation: T.AddEquation,
    vertexShader: `uniform float time, high; attribute vec3 kind; varying float vShow, vSway, vSeed;
      void main() {
        float t = fract(kind.x + time / 150.), s = kind.y; vec3 p = position;
        p.y = mix(mix(5., 13., kind.z), 88., t * (.75 + .25 * t)); p.x += t * 26. - 8. + sin(time * .11 + s * 40.) * 2.4; p.z += cos(time * .09 + s * 60.) * 2.4;
        vec4 q = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q;
        gl_PointSize = min(high * projectionMatrix[1][1] * .5 * (4.6 + s * 2.) / max(-q.z, 1.), 220.);
        vShow = smoothstep(0., .05, t) * smoothstep(1., .72, t) * exp(-max(-q.z - 40., 0.) * .006); vSway = sin(time * .7 + s * 30.) * .13; vSeed = s;
      }`,
    fragmentShader: `uniform float time; varying float vShow, vSway, vSeed;
      void main() {
        vec2 p = (gl_PointCoord - .5) * 2.; p.y = -p.y; p = mat2(cos(vSway), sin(vSway), -sin(vSway), cos(vSway)) * p * 2.5; float soft = fwidth(p.y) * 1.2 + .02;
        // Wider at the shoulder than at the mouth, and round on top.
        float wide = mix(.56, .84, smoothstep(-.9, .45, p.y)) * sqrt(max(0., 1. - pow(max(p.y - .35, 0.) / .62, 2.))), body = smoothstep(soft, -soft, abs(p.x) - wide) * smoothstep(-.92 - soft, -.92 + soft, p.y) * smoothstep(.97, .97 - soft, p.y);
        float flame = .9 + .1 * sin(time * 7. + vSeed * 90.) * sin(time * 4.3 + vSeed * 50.), low = exp(-(p.y + .92) * 1.25), side = p.x / max(wide, .05), rib = 1. - .16 * smoothstep(.75, 1., abs(sin(side * 4.7)));
        vec3 paper = mix(vec3(.62, .13, .03), vec3(1.9, .95, .3), clamp(low, 0., 1.)) * (1. - .35 * side * side) * rib * flame;
        float d = length(p + vec2(0., .25)), halo = max(0., 1. - d / 2.4); vec3 glow = vec3(1., .42, .12) * halo * halo * halo * .5 * flame;
        gl_FragColor = vec4((paper * body + glow * (1. - body)) * vShow, body * vShow);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  points.frustumCulled = false; points.renderOrder = 0; return points;
}
