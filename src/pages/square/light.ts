import * as T from 'three';
import type { Corner } from './wire';

/**
 * The colour each corner throws on the ground, the stages and the people
 * around it. Real lamps would cost a phone far too much, eight at a time over a
 * thousand people, so every material works this out for itself per vertex.
 */
export type Glow = { lamps: { value: T.Vector4[] }; tints: { value: T.Color[] } };

export function glow(corners: Corner[]): Glow {
  return {
    // x, z, reach, power
    lamps: { value: corners.map(({ x, z, s }) => new T.Vector4(x, z, 7.5 * s, 0.35)) },
    tints: { value: corners.map(({ tint }) => new T.Color(tint)) },
  };
}

export function glowing<M extends T.MeshStandardMaterial>(material: M, { lamps, tints }: Glow, more?: (shader: T.WebGLProgramParametersWithUniforms) => void): M {
  const count = lamps.value.length;
  material.onBeforeCompile = shader => {
    more?.(shader);
    Object.assign(shader.uniforms, { lamps, tints });
    shader.vertexShader = `uniform vec4 lamps[${count}]; uniform vec3 tints[${count}]; varying vec3 vGlow;\n` + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      {
        vec3 here = (modelMatrix * vec4(transformed, 1.)).xyz, facing = normalize(mat3(modelMatrix) * objectNormal); vGlow = vec3(0.);
        for (int i = 0; i < ${count}; i++) {
          vec3 to = vec3(lamps[i].x, 3.4, lamps[i].y) - here; float away = length(to), fall = 1. / (1. + pow(away / (lamps[i].z * .55), 2.6));
          vGlow += tints[i] * lamps[i].w * fall * (.3 + .7 * max(dot(facing, to / away), 0.));
        }
      }`);
    shader.fragmentShader = 'varying vec3 vGlow;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * vGlow * 3.2;\n#include <opaque_fragment>');
  };
  // Three tells programs apart by this function's text, which is the same for every material here.
  const key = String(more ?? '');
  material.customProgramCacheKey = () => key;
  return material;
}
