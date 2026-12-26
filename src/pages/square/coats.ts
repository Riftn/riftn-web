import { Color } from 'three';

/** The first bone of the left side, and how many a side: the collarbone, the upper arm, the forearm, the hand and its fingers, then the leg from 7 on. */
const LIMBS = 6, SIDE = 11, HAND = 3, THIGH = 7, NECK = 4;
/** How far it stands off the body, in metres. */
const THICK = 0.021;
/** Bodies with something round the neck already: a headscarf that lies over the shoulders, and a hood that is up. */
export const HOODED = [4, 22];
/** The colours it comes in. */
const COLOURS = [0x23262e, 0x2c3a5e, 0x7d2b34, 0xc9882f, 0x3f6b4f, 0xd8cdb8, 0xb4532f, 0x2f7f86, 0x8f97a3, 0x8a4a6b, 0x4d6fb0, 0xa8322f];
/** Who has one: most people, but not over a headscarf that reaches the chest. */
export const coated = (body: number, roll: number) => body !== HOODED[0] && roll < 0.66;
/** One of them as a single number, for the last free place in somebody's row. 0 is nobody's coat. */
export const dyed = (roll: number) => new Color(COLOURS[Math.floor(roll * COLOURS.length)]).getHex();

const colour = 'vec3 dyed(float n) { vec3 c = vec3(floor(n / 65536.), mod(floor(n / 256.), 256.), mod(n, 256.)) / 255.; return c * c; }';

/**
 * A quilted winter coat. It has no shape of its own: whatever someone wears above
 * the hips moves outwards, sleeves or not, takes one colour, and gets the rows of
 * down stitched into it by the light.
 */
export const quilted = {
  corner: `
    varying vec4 vQuilt; flat varying vec4 vCoat; float puffed = 0.; ${colour}
    void quilted(float coat) {
      vCoat = vec4(0.); vQuilt = vec4(0.); if (coat < .5) return;
      float on = 0., arm = 0., kind = floor(spot.w * 32767. / 5400. + .00005);
      for (int i = 0; i < 4; i++) { int bone = int(joint[i] + .5), limb = bone < ${LIMBS} ? -1 : (bone - ${LIMBS}) % ${SIDE}; on += weight[i] * (bone < ${NECK} || limb >= 0 && limb < ${HAND} || limb == ${THIGH} ? 1. : 0.); arm += weight[i] * (limb == 1 || limb == 2 ? 1. : 0.); }
      vec3 at = spot.xyz * tall; puffed = kind > 2.5 ? 0. : on * ${THICK};
      // Down the body, down the sleeve, which of the two, and across the front.
      vQuilt = vec4(at.y, (abs(at.x) - at.y) * .7071, arm, normal.z > 0. ? at.x : sign(at.x) * 9.);
      // Narrow rows of down, wide ones, or in between; with every third the shoulders are darker.
      float cut = fract(coat / 977.); vCoat = vec4(dyed(coat), (cut < .3 ? .056 : cut < .75 ? .082 : .115) * (fract(cut * 7.) < .34 ? -1. : 1.));
    }`,
  dot: `
    varying vec4 vQuilt; flat varying vec4 vCoat;
    /** How thick the down is there, from a seam to the middle of a row, and how much of a seam or zip it is. */
    vec2 quilted() {
      bool arm = vQuilt.z > .5; float t = fract((arm ? vQuilt.y : vQuilt.x) / max(abs(vCoat.w), .01)) * 2. - 1., across = arm ? vQuilt.x : vQuilt.y * 1.4142 + vQuilt.x, zip = 1. - smoothstep(.003, .012, abs(vQuilt.w));
      t *= t; return vec2((1. - t * t * .85) * (1. - .3 * zip) + .08 * t * sin(across * 230. + sin(across * 71.) * 2.), max(smoothstep(.7, 1., t), zip * .8));
    }
    vec3 coat(vec2 quilt) { return vCoat.rgb * (vCoat.w < 0. ? mix(1., .3, smoothstep(1.29, 1.3, vQuilt.x)) : 1.) * (.62 + .38 * quilt.x) * (1. - .45 * quilt.y); }`,
 far: {
    corner: `
    float puffed = 0.; vec4 coated = vec4(0.); ${colour}
    void quilted(float coat) {
      if (coat < .5) return; int bone = int(joint.x + .5), limb = bone < ${LIMBS} ? -1 : (bone - ${LIMBS}) % ${SIDE}; if (bone >= ${NECK} && (limb < 0 || limb >= ${HAND})) return;
      puffed = ${THICK}; coated = vec4(dyed(coat) * (fract(fract(coat / 977.) * 7.) < .34 && spot.y * tall > 1.295 ? .3 : 1.), 2.);
    }`,
  },
};
