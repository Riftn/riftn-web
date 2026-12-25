import * as T from 'three';

/**
 * What a film gets after the camera: bright things bleed into the air around
 * them, then the colours are developed. The scene is drawn into a picture that
 * can hold real brightness, so a lamp is a hundred times lighter than a wall.
 */
const flat = 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }';

export function finish(renderer: T.WebGLRenderer, { samples, bloom }: { samples: number; bloom: number }) {
  const picture = new T.WebGLRenderTarget(8, 8, { type: T.HalfFloatType, samples, stencilBuffer: true, depthBuffer: true });
  const steps = Array.from({ length: bloom }, () => new T.WebGLRenderTarget(8, 8, { type: T.HalfFloatType, depthBuffer: false }));
  const sheet = new T.Mesh(new T.PlaneGeometry(2, 2)), stage = new T.Scene(), eye = new T.Camera(); sheet.frustumCulled = false; stage.add(sheet);
  const pass = (uniforms: Record<string, T.IUniform>, body: string, more: T.ShaderMaterialParameters = {}) => new T.ShaderMaterial({ uniforms, vertexShader: flat, fragmentShader: `varying vec2 u; ${body}`, depthTest: false, depthWrite: false, toneMapped: false, ...more });
  const shrink = pass({ from: { value: null }, px: { value: new T.Vector2() }, first: { value: 0 } }, `
    uniform sampler2D from; uniform vec2 px; uniform float first;
    vec3 take(vec2 o) { vec3 c = min(texture2D(from, u + o * px).rgb, vec3(24.)); return first > .5 ? c / (1. + max(c.r, max(c.g, c.b)) * .25) : c; }
    void main() {
      vec3 c = take(vec2(0.)) * .25 + (take(vec2(-1.)) + take(vec2(1.)) + take(vec2(1., -1.)) + take(vec2(-1., 1.))) * .125 + (take(vec2(-2., 0.)) + take(vec2(2., 0.)) + take(vec2(0., 2.)) + take(vec2(0., -2.))) * .0625;
      if (first > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.35, 1.6, l) * .92 + .08; }
      gl_FragColor = vec4(c, 1.);
    }`);
  const spread = pass({ from: { value: null }, px: { value: new T.Vector2() }, share: { value: 1 } }, `
    uniform sampler2D from; uniform vec2 px; uniform float share;
    void main() { vec3 c = texture2D(from, u).rgb * 4.; for (int i = 0; i < 4; i++) { float a = float(i) * 1.5708; vec2 o = vec2(cos(a), sin(a)); c += texture2D(from, u + o * px).rgb * 2. + texture2D(from, u + (o + o.yx * vec2(-1., 1.)) * px).rgb; } gl_FragColor = vec4(c / 16. * share, 1.); }`,
  { blending: T.AdditiveBlending, transparent: true });
  const develop = pass({ from: { value: picture.texture }, haze: { value: steps[0]?.texture ?? null }, power: { value: bloom ? 0.17 : 0 }, time: { value: 0 }, exposure: { value: 1.8 }, wide: { value: 1 }, px: { value: new T.Vector2() } }, `
    uniform sampler2D from, haze; uniform float power, time, exposure, wide; uniform vec2 px;
    float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    vec3 film(vec3 x) {
      // The curve of film stock: a soft toe, and highlights that lose their colour before they clip.
      const mat3 into = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777), back = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602);
      x = into * x; x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .432951) + .238081); return clamp(back * x, 0., 1.);
    }
    void main() {
      vec3 c = texture2D(from, u).rgb;
      // A touch of sharpening, since four samples and a small screen soften the stone.
      vec3 near = (texture2D(from, u + vec2(px.x, 0.)).rgb + texture2D(from, u - vec2(px.x, 0.)).rgb + texture2D(from, u + vec2(0., px.y)).rgb + texture2D(from, u - vec2(0., px.y)).rgb) * .25; c = max(c + (min(c, 1.) - min(near, 1.)) * .28, 0.);
      if (power > 0.) c += texture2D(haze, u).rgb * power;
      vec2 q = (u - .5) * vec2(min(wide, 1.35), 1.); c *= exposure * (1. - .4 * smoothstep(.3, 1.1, length(q) * 1.15));
      c = film(c); float l = dot(c, vec3(.25, .65, .1));
      // Cool in the shadows, warm in the lights.
      c = mix(vec3(l), c, 1.14); c += (vec3(-.006, .0, .02) * (1. - smoothstep(0., .4, l)) + vec3(.018, .006, -.014) * smoothstep(.35, 1., l)); c = max(c, 0.);
      c = mix(c * 12.92, 1.055 * pow(c, vec3(.41667)) - .055, step(.0031308, c)); gl_FragColor = vec4(c + (h(gl_FragCoord.xy + fract(time) * 61.) - .5) / 90., 1.);
    }`);
  const draw = (material: T.ShaderMaterial, to: T.WebGLRenderTarget | null) => { sheet.material = material; renderer.setRenderTarget(to); renderer.render(stage, eye); };
  const size = new T.Vector2();
  return {
    picture,
    render(scene: T.Scene, camera: T.Camera, time: number) {
      renderer.getDrawingBufferSize(size);
      if (picture.width !== size.x || picture.height !== size.y) {
        picture.setSize(size.x, size.y); steps.forEach((step, i) => step.setSize(Math.max(2, size.x >> i + 1), Math.max(2, size.y >> i + 1)));
        develop.uniforms.wide.value = size.x / size.y; develop.uniforms.px.value.set(1 / size.x, 1 / size.y);
      }
      const { autoClear } = renderer; renderer.setRenderTarget(picture); renderer.clear(); renderer.render(scene, camera);
      if (develop.uniforms.power.value) {
        let from = picture; shrink.uniforms.first.value = 1;
        for (const step of steps) { shrink.uniforms.from.value = from.texture; shrink.uniforms.px.value.set(1 / from.width, 1 / from.height); draw(shrink, step); from = step; shrink.uniforms.first.value = 0; }
        renderer.autoClear = false;
        for (let i = steps.length - 1; i > 0; i--) { spread.uniforms.from.value = steps[i].texture; spread.uniforms.px.value.set(1 / steps[i].width, 1 / steps[i].height); spread.uniforms.share.value = 0.95; draw(spread, steps[i - 1]); }
        renderer.autoClear = autoClear;
      }
      develop.uniforms.time.value = time; draw(develop, null);
    },
    /** Lets the graphics card read every recipe while the loading picture is still up, or the first second would stand still. */
    ready(scene: T.Scene, camera: T.Camera) {
      renderer.setRenderTarget(picture); const read = renderer.compileAsync(scene, camera); renderer.setRenderTarget(null);
      return Promise.race([read, new Promise(done => setTimeout(done, 9000))]);
    },
    /** Stops the glow on a device that cannot keep up. */
    dull() { develop.uniforms.power.value = 0; },
    dispose() { picture.dispose(); steps.forEach(step => step.dispose()); sheet.geometry.dispose(); for (const material of [shrink, spread, develop]) material.dispose(); },
  };
}
