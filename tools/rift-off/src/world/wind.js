import * as THREE from 'three';

/**
 * WIND: one breeze for the whole world.
 *
 * Grass, leaves and vines all bend in the vertex shader from the same few
 * numbers, and the depth pass bends them the same way, so shading and motion
 * agree. Up to six bodies (you and the nearest machines) press the grass down
 * as they walk through it, which is how you spot something you cannot see.
 *
 * A mesh opts in with `userData.owSway = [grass, leaf]`:
 *   grass  bend that grows with height above the plant's own foot
 *   leaf   the same small flutter everywhere
 */
export const PUSHERS = 6;

export const WIND = {
  /** x time, y strength, zw direction */
  owWind: { value: new THREE.Vector4(0, 1, 0.8, 0.6) },
  /** x, z, radius, how far down it presses */
  owPush: { value: Array.from({ length: PUSHERS }, () => new THREE.Vector4(0, 0, 0, 0)) },
};

export const WIND_GLSL = /* glsl */ `
uniform vec4 owWind;
uniform vec4 owPush[ ${PUSHERS} ];
uniform vec2 owSway;
vec3 owBend( vec3 w, float h ) {
  float t = owWind.x;
  // Fronts that travel over the field, broken up across the wind.
  float along = dot( w.xz, owWind.zw ), across = dot( w.xz, vec2( - owWind.w, owWind.z ) );
  float g = 0.5 + 0.5 * sin( along * 0.21 - t * 1.05 + 1.3 * sin( across * 0.11 + t * 0.13 ) );
  g *= g * ( 0.75 + 0.45 * sin( along * 0.53 - t * 1.9 + 1.7 * sin( across * 0.31 ) ) );
  g += 0.12;
  float f = sin( t * 4.6 + w.x * 3.1 + w.z * 2.7 + w.y * 2.3 );
  float hh = clamp( h, 0.0, 1.6 );
  float a = owSway.x * hh * hh + owSway.y;
  vec3 o = vec3( owWind.z, 0.0, owWind.w ) * ( ( 0.25 + g + 0.16 * f ) * owWind.y * a );
  o.y += f * 0.35 * owSway.y * owWind.y;
  if ( owSway.x > 0.0 ) {
    for ( int i = 0; i < ${PUSHERS}; i ++ ) {
      vec4 p = owPush[ i ];
      if ( p.z <= 0.0 ) continue;
      vec2 d = w.xz - p.xy;
      float l = length( d );
      float k = 1.0 - smoothstep( p.z * 0.35, p.z, l );
      o.xz += d / max( l, 0.05 ) * ( k * hh * 0.55 );
      o.y -= k * hh * p.w;
    }
    o.y -= dot( o.xz, o.xz ) * 0.45 / max( hh, 0.2 );
  }
  return o;
}
`;

/** Bend a built-in three.js material. Call from its onBeforeCompile. */
export function bendShader(sh, grass, leaf) {
  sh.uniforms.owWind = WIND.owWind;
  sh.uniforms.owPush = WIND.owPush;
  sh.uniforms.owSway = { value: new THREE.Vector2(grass, leaf) };
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${WIND_GLSL}`).replace(
    '#include <project_vertex>',
    /* glsl */ `
    mat4 owM = modelMatrix;
    #ifdef USE_INSTANCING
      owM = modelMatrix * instanceMatrix;
    #endif
    vec3 owW = ( owM * vec4( transformed, 1.0 ) ).xyz;
    owW += owBend( owW, owW.y - owM[ 3 ].y );
    vec4 mvPosition = viewMatrix * vec4( owW, 1.0 );
    gl_Position = projectionMatrix * mvPosition;`
  );
}
