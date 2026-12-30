/** Shared by the visible sky and the reflection probe. */
export const SKY_GLSL = /* glsl */ `
precision highp float;
uniform vec3 uZenith, uMid, uHorizon, uCloud, uKeyDir, uKeyCol, uFogCol;
uniform vec4 uAir;
uniform float uTime, uPulse;

float h11( float p ) { p = fract( p * 0.1031 ); p *= p + 33.33; p *= p + p; return fract( p ); }
float h21( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float vn( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ),
              mix( h21( i + vec2( 0, 1 ) ), h21( i + vec2( 1, 1 ) ), f.x ), f.y );
}
float fbm( vec2 p, int n ) {
  float a = 0.5, s = 0.0;
  for ( int i = 0; i < 5; i ++ ) {
    if ( i >= n ) break;
    s += a * vn( p );
    p = mat2( 1.6, 1.2, -1.2, 1.6 ) * p + 7.3;
    a *= 0.5;
  }
  return s;
}

vec3 skyColor( vec3 d, int q ) {
  float y = d.y;
  float up = max( y, 0.0 );
  vec3 col = mix( uHorizon, uMid, 1.0 - exp( -up * 6.0 ) );
  col = mix( col, uZenith, smoothstep( 0.12, 0.85, up ) );

  // The low sun side of the sky is warmer and brighter than the far side.
  float sun = max( dot( normalize( vec3( d.x, 0.12, d.z ) ), normalize( vec3( uKeyDir.x, 0.12, uKeyDir.z ) ) ), 0.0 );
  col += uHorizon * ( 0.55 * pow( sun, 5.0 ) * exp( -up * 4.5 ) );
  float disc = max( dot( d, uKeyDir ), 0.0 );
  col += uKeyCol * ( 0.045 * pow( disc, 26.0 ) + 0.16 * pow( disc, 220.0 ) + 1.4 * smoothstep( 0.9994, 0.9998, disc ) );

  float pulse = uPulse;

  // Stars, only for the visible sky.
  if ( q > 0 && uAir.z > 0.01 && y > 0.0 ) {
    vec2 sp = d.xz / ( 0.35 + y ) * 190.0;
    float s = h21( floor( sp ) );
    vec2 f = fract( sp ) - 0.5;
    float tw = 0.7 + 0.3 * sin( uTime * ( 1.0 + s * 3.0 ) + s * 60.0 );
    col += vec3( 0.75, 0.85, 1.0 ) * ( smoothstep( 0.992, 1.0, s ) * exp( -dot( f, f ) * 26.0 ) * tw * uAir.z * smoothstep( 0.05, 0.4, y ) );
  }

  // One cloud deck, lit from behind by the sun.
  float cloud = 0.0;
  if ( y > 0.015 && uAir.w > 0.0 ) {
    vec2 cp = d.xz / ( y + 0.16 ) * 1.15 + vec2( uTime * 0.012, uTime * 0.004 );
    float n = fbm( cp, q > 0 ? 5 : 3 );
    cloud = smoothstep( 0.78 - uAir.w * 0.5, 1.02 - uAir.w * 0.34, n + 0.12 );
    float thick = smoothstep( 0.45, 0.85, n );
    vec3 cc = mix( uCloud, uZenith * 0.7 + uMid * 0.25, thick * 0.75 );
    cc += uCloud * pow( disc, 6.0 ) * 0.9 * ( 1.0 - thick );
    cc += vec3( 0.8, 0.9, 1.0 ) * pulse * ( 1.0 - 0.6 * thick );
    col = mix( col, cc, cloud * smoothstep( 0.015, 0.16, y ) * 0.92 );
  }

  // Two rows of far ruins with trees along their feet. They fade into the
  // haze, so they cost a few lookups and give the city a horizon all round.
  if ( y < 0.36 ) {
    float az = atan( d.z, d.x );
    for ( int k = 0; k < 2; k ++ ) {
      float fk = float( k );
      float n = 64.0 + fk * 58.0;
      float a = ( az / 6.2831853 + 0.5 ) * n + fk * 0.37;
      float id = floor( a );
      float r = h11( id + fk * 131.0 );
      float fx = fract( a );
      float hgt = ( 0.04 + 0.2 * r * r * r + 0.05 * vn( vec2( id * 0.13, 3.0 ) ) ) * ( 1.22 - fk * 0.4 );
      // broken tops: a bite out of one side, in storeys
      float bite = h11( id * 2.3 + 7.0 );
      float edge = bite < 0.5 ? fx : 1.0 - fx;
      hgt *= 1.0 - 0.45 * smoothstep( 0.35, 0.95, edge ) * step( 0.25, r );
      hgt = floor( hgt * 95.0 ) / 95.0 + 0.004 * vn( vec2( a * 23.0, 1.0 ) );
      float inset = 0.05 + 0.2 * h11( id * 3.7 );
      float body = step( inset, fx ) * step( fx, 1.0 - inset * 0.6 ) * smoothstep( 0.0014, -0.0014, y - hgt );
      float tree = ( 0.03 + 0.045 * vn( vec2( a * 1.7, 9.0 ) ) + 0.014 * vn( vec2( a * 13.0, 4.0 ) ) ) * ( 1.15 - fk * 0.35 );
      float wood = smoothstep( 0.002, -0.002, y - tree );
      vec3 veil = uFogCol * 1.35 + uHorizon * 0.1;
      vec3 far = mix( uZenith * 0.3 + uFogCol * 0.35, veil, 0.42 + 0.34 * fk );
      if ( q > 0 ) {
        vec2 w = vec2( fx * 9.0, y * 190.0 );
        vec2 wf = fract( w );
        float hole = step( 0.22, wf.x ) * step( wf.x, 0.8 ) * step( 0.32, wf.y ) * step( 0.25, h21( floor( w ) + id * 17.0 ) );
        far *= 1.0 - 0.16 * hole * ( 1.0 - 0.6 * fk );
      }
      col = mix( col, far, body );
      col = mix( col, mix( uFogCol * vec3( 0.42, 0.55, 0.34 ), veil, 0.38 + 0.36 * fk ), wood );
    }
  }

  float murk = exp( -abs( y ) * 13.0 );
  col = mix( col, uFogCol * 1.5 + uHorizon * 0.12, murk * 0.62 );
  return col;
}
`;

export const DOME_VERT = /* glsl */ `
uniform mat4 uInvProj;
uniform mat4 uCamWorld;
out vec3 vRay;
void main() {
  vec2 ndc = position.xy;
  vec4 h = uInvProj * vec4( ndc, 1.0, 1.0 );
  vec3 vd = h.xyz / h.w;
  vd /= max( 1.0e-6, -vd.z );
  vRay = mat3( uCamWorld ) * vd;
  gl_Position = vec4( ndc, 1.0, 1.0 );
}
`;

export const DOME_FRAG = /* glsl */ `
in vec3 vRay;
layout(location = 0) out vec4 fragColor;
void main() {
  fragColor = vec4( max( skyColor( normalize( vRay ), 1 ), 0.0 ), 1.0 );
}
`;

/** Equirectangular bake. Below the horizon: grass and soil. */
export const ENV_FRAG = /* glsl */ `
in vec2 vUv;
layout(location = 0) out vec4 fragColor;
void main() {
  float az = ( vUv.x - 0.5 ) * 6.2831853;
  float lat = ( vUv.y - 0.5 ) * 3.14159265;
  float cl = cos( lat );
  vec3 d = vec3( cl * cos( az ), sin( lat ), cl * sin( az ) );
  vec3 c = skyColor( normalize( vec3( d.x, abs( d.y ), d.z ) ), 0 );
  if ( d.y < 0.0 ) c = mix( c * 0.5, ( uFogCol * 0.35 + uKeyCol * 0.02 ) * vec3( 0.8, 1.0, 0.45 ), smoothstep( 0.0, -0.3, d.y ) );
  // Walls and trees stand round you: the low sky is greener and dimmer.
  float band = exp( -pow( ( d.y - 0.06 ) * 5.0, 2.0 ) );
  c = mix( c, c * vec3( 0.5, 0.62, 0.4 ), band * smoothstep( 0.3, 0.6, vn( vec2( az * 4.0, 2.0 ) ) ) );
  fragColor = vec4( min( c, vec3( 9.0 ) ), 1.0 );
}
`;

/**
 * Sun in the air: how much of the first stretch of every view ray the sun can
 * reach, read from the shadow cascades. Drawn small and blurred.
 */
export const shaftFrag = (cascades, steps) => /* glsl */ `
precision highp float;
precision highp sampler2DArray;
uniform sampler2D tDepth;
uniform sampler2DArray owCsmMaps;
uniform mat4 owCsmMatrix[ ${cascades} ];
uniform vec4 owCsmSplit;
uniform mat4 uInvProj, uCamWorld;
uniform vec3 uCamPos;
uniform float uFrame;
in vec2 vUv;
layout(location = 0) out vec4 fragColor;
void main() {
  float z = texture( tDepth, vUv ).r;
  if ( z <= 0.0 ) z = 1e4;
  vec4 h = uInvProj * vec4( vUv * 2.0 - 1.0, 1.0, 1.0 );
  vec3 vd = h.xyz / h.w;
  vd /= max( 1e-6, - vd.z );
  float far = min( z, owCsmSplit[ ${cascades - 1} ] * 0.92 );
  vec3 dir = mat3( uCamWorld ) * vd;
  float n = fract( 52.9829189 * fract( dot( gl_FragCoord.xy + uFrame * 5.588, vec2( 0.06711056, 0.00583715 ) ) ) );
  float sum = 0.0;
  float prev = 0.0;
  for ( int i = 0; i < ${steps}; i ++ ) {
    float t = ( float( i ) + n ) / float( ${steps} );
    t = far * t * t;
    float seg = t - prev;
    prev = t;
    vec3 p = uCamPos + dir * t;
    int c = ${cascades - 1};
    for ( int k = ${cascades - 1}; k >= 0; k -- ) if ( t < owCsmSplit[ k ] ) c = k;
    vec4 s = owCsmMatrix[ c ] * vec4( p, 1.0 );
    vec3 q = s.xyz / s.w * 0.5 + 0.5;
    float lit = step( q.z - 0.0006, texture( owCsmMaps, vec3( q.xy, float( c ) ) ).r );
    sum += lit * seg * exp( - max( p.y, 0.0 ) * 0.045 ) * exp( - t * 0.02 );
  }
  fragColor = vec4( sum, 0.0, 0.0, 1.0 );
}
`;

export const SHAFT_BLUR = /* glsl */ `
precision highp float;
uniform sampler2D tColor;
uniform vec2 uStep;
in vec2 vUv;
layout(location = 0) out vec4 fragColor;
void main() {
  float s = texture( tColor, vUv ).r * 0.227;
  s += ( texture( tColor, vUv + uStep * 1.385 ).r + texture( tColor, vUv - uStep * 1.385 ).r ) * 0.3162;
  s += ( texture( tColor, vUv + uStep * 3.231 ).r + texture( tColor, vUv - uStep * 3.231 ).r ) * 0.0703;
  fragColor = vec4( s, 0.0, 0.0, 1.0 );
}
`;

export const HAZE_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform sampler2D tShaft;
uniform mat4 uInvProj, uCamWorld;
uniform vec3 uCamPos, uFogCol, uHorizon, uKeyDir, uKeyCol;
uniform vec4 uAir;
uniform float uPulse, uShaft;
in vec2 vUv;
layout(location = 0) out vec4 fragColor;
void main() {
  vec4 c = texture( tColor, vUv );
  float z = texture( tDepth, vUv ).r;
  vec4 h = uInvProj * vec4( vUv * 2.0 - 1.0, 1.0, 1.0 );
  vec3 vd = h.xyz / h.w;
  vec3 rd = mat3( uCamWorld ) * normalize( vd );
  float toSun = max( dot( rd, uKeyDir ), 0.0 );
  if ( z > 0.0 ) {
    vd *= z / max( 1e-6, -vd.z );
    float dist = length( vd );
    // Exponential height fog, integrated in closed form.
    float b = uAir.y;
    float k = rd.y * b;
    float t = abs( k ) > 1e-5 ? ( 1.0 - exp( -k * dist ) ) / k : dist;
    float od = uAir.x * exp( -max( uCamPos.y, 0.0 ) * b ) * max( t, 0.0 );
    float f = 1.0 - exp( -od );
    vec3 fog = uFogCol + uKeyCol * ( 0.028 * pow( toSun, 4.0 ) ) + vec3( 0.3, 0.35, 0.4 ) * uPulse;
    c.rgb = mix( c.rgb, fog, clamp( f, 0.0, 0.94 ) );
  }
  if ( uShaft > 0.0 ) {
    // Forward scattering: bright towards the sun, still there with it behind you.
    float ph = 0.0007 + 0.0058 * pow( toSun, 5.0 ) + 0.0014 * toSun;
    c.rgb += uKeyCol * ( texture( tShaft, vUv ).r * ph * uShaft );
  }
  fragColor = c;
}
`;
