/** Shared by the visible sky and the reflection probe. */
export const SKY_GLSL = /* glsl */ `
precision highp float;
uniform vec3 uZenith, uMid, uHorizon, uCloud, uRift, uRiftEdge, uKeyDir, uKeyCol, uFogCol;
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

// The tear hangs over the north end of the map, a little off centre.
const vec3 RIFT_DIR = vec3( 0.149, 0.452, -0.879 );
const vec3 RIFT_X = vec3( 0.9859, 0.0, 0.1671 );
const vec3 RIFT_Y = vec3( -0.0755, 0.8919, 0.4457 );

/** x: distance to the crack, y: how open it is here, z: glow around it. */
vec3 riftShape( vec3 d, int q ) {
  float facing = dot( d, RIFT_DIR );
  if ( facing < 0.2 ) return vec3( 9.0, 0.0, 0.0 );
  vec2 p = vec2( dot( d, RIFT_X ), dot( d, RIFT_Y ) ) / facing;
  float y = p.y * 1.25;
  float open = pow( max( 0.0, 1.0 - y * y * 3.4 ), 0.8 );
  float zig = ( vn( vec2( y * 5.0, 1.7 ) ) - 0.5 ) * 0.17
            + ( vn( vec2( y * 17.0, 4.1 ) ) - 0.5 ) * 0.06;
  if ( q > 0 ) zig += ( vn( vec2( y * 58.0, uTime * 0.6 ) ) - 0.5 ) * 0.014;
  float w = 0.072 * open * ( 0.6 + 0.8 * vn( vec2( y * 9.0, 8.0 ) ) );
  float dist = abs( p.x - zig - p.y * 0.16 ) - w;
  float glow = exp( -length( vec2( p.x - zig * 0.5, p.y * 0.55 ) ) * 3.4 );
  return vec3( dist, open, glow );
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
  col += uKeyCol * ( 0.05 * pow( disc, 90.0 ) + 0.9 * smoothstep( 0.99955, 0.9998, disc ) );

  vec3 rs = riftShape( d, q );
  float pulse = 1.0 + uPulse * 1.6;

  // Stars, only for the visible sky.
  if ( q > 0 && uAir.z > 0.01 && y > 0.0 ) {
    vec2 sp = d.xz / ( 0.35 + y ) * 190.0;
    float s = h21( floor( sp ) );
    vec2 f = fract( sp ) - 0.5;
    float tw = 0.7 + 0.3 * sin( uTime * ( 1.0 + s * 3.0 ) + s * 60.0 );
    col += vec3( 0.75, 0.85, 1.0 ) * ( smoothstep( 0.992, 1.0, s ) * exp( -dot( f, f ) * 26.0 ) * tw * uAir.z * smoothstep( 0.05, 0.4, y ) );
  }

  // One cloud deck, lit from below by the city and from behind by the tear.
  float cloud = 0.0;
  if ( y > 0.015 && uAir.w > 0.0 ) {
    vec2 cp = d.xz / ( y + 0.16 ) * 1.15 + vec2( uTime * 0.012, uTime * 0.004 );
    float n = fbm( cp, q > 0 ? 5 : 3 );
    cloud = smoothstep( 0.78 - uAir.w * 0.5, 1.02 - uAir.w * 0.34, n + 0.12 );
    float thick = smoothstep( 0.45, 0.85, n );
    vec3 cc = mix( uCloud, uZenith * 0.7 + uMid * 0.25, thick * 0.75 );
    cc += uCloud * pow( disc, 6.0 ) * 0.9 * ( 1.0 - thick );
    cc += uRiftEdge * rs.z * ( 0.55 + 0.9 * ( 1.0 - thick ) ) * pulse;
    col = mix( col, cc, cloud * smoothstep( 0.015, 0.16, y ) * 0.92 );
  }

  // The tear itself: hot rim, a starfield-like void inside, light bleeding out.
  if ( rs.x < 8.0 ) {
    col += uRiftEdge * ( rs.z * rs.z * 0.62 * pulse );
    float body = smoothstep( 0.006, -0.012, rs.x ) * step( 0.02, rs.y );
    float rim = exp( -abs( rs.x ) * 95.0 ) * smoothstep( 0.0, 0.25, rs.y );
    float haze = exp( -max( rs.x, 0.0 ) * 17.0 ) * smoothstep( 0.0, 0.5, rs.y );
    float swirl = q > 0 ? fbm( vec2( rs.x * 26.0, d.y * 14.0 - uTime * 0.35 ), 3 ) : 0.5;
    vec3 inner = uRift * ( 0.5 + 2.6 * swirl * swirl ) + vec3( 0.5 ) * smoothstep( 0.62, 0.8, swirl );
    col = mix( col, inner * pulse, body );
    col += ( uRift * 2.6 + 0.7 ) * rim * pulse + uRiftEdge * haze * 0.85 * pulse;
  }

  // Two rows of far towers. They fade into the haze, so they cost one lookup
  // each and give the city a horizon in every direction.
  if ( y < 0.34 ) {
    float az = atan( d.z, d.x );
    for ( int k = 0; k < 2; k ++ ) {
      float fk = float( k );
      float n = 74.0 + fk * 62.0;
      float a = ( az / 6.2831853 + 0.5 ) * n + fk * 0.37;
      float id = floor( a );
      float r = h11( id + fk * 131.0 );
      float hgt = ( 0.055 + 0.17 * r * r * r + 0.045 * vn( vec2( id * 0.13, 3.0 ) ) ) * ( 1.18 - fk * 0.36 );
      float fx = fract( a );
      float inset = 0.06 + 0.2 * h11( id * 3.7 );
      if ( y > hgt * 0.72 ) inset += 0.16;
      float body = step( inset, fx ) * step( fx, 1.0 - inset * 0.6 ) * smoothstep( 0.0012, -0.0012, y - hgt );
      vec3 far = mix( uFogCol * 1.25, uZenith * 0.5 + uFogCol * 0.45, 0.35 + 0.4 * ( 1.0 - fk ) );
      if ( q > 0 ) {
        vec2 w = vec2( fx * 9.0, y * 210.0 );
        float lit = step( 0.72, h21( floor( w ) + id * 17.0 ) );
        vec2 wf = fract( w );
        lit *= step( 0.2, wf.x ) * step( wf.x, 0.8 ) * step( 0.3, wf.y );
        vec3 wc = mix( vec3( 1.0, 0.62, 0.3 ), vec3( 0.3, 0.75, 1.0 ), step( 0.55, h11( id * 5.1 ) ) );
        far += wc * lit * ( 0.42 - fk * 0.16 ) * smoothstep( 0.0, 0.05, y );
        float crown = smoothstep( 0.004, 0.0, abs( y - hgt + 0.004 ) ) * step( 0.7, r );
        far += mix( uRiftEdge, uRift, h11( id * 9.0 ) ) * crown * 1.3;
      }
      far += uRiftEdge * rs.z * 0.25 * pulse;
      col = mix( col, far, body );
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

/** Equirectangular bake. Below the horizon: wet street under city light. */
export const ENV_FRAG = /* glsl */ `
in vec2 vUv;
layout(location = 0) out vec4 fragColor;
void main() {
  float az = ( vUv.x - 0.5 ) * 6.2831853;
  float lat = ( vUv.y - 0.5 ) * 3.14159265;
  float cl = cos( lat );
  vec3 d = vec3( cl * cos( az ), sin( lat ), cl * sin( az ) );
  vec3 c = skyColor( normalize( vec3( d.x, abs( d.y ), d.z ) ), 0 );
  if ( d.y < 0.0 ) c = mix( c * 0.5, uFogCol * 0.6, smoothstep( 0.0, -0.3, d.y ) );
  // Neon at street level: soft bands of colour for wet surfaces to pick up.
  float band = exp( -pow( ( d.y - 0.1 ) * 7.0, 2.0 ) );
  float n = vn( vec2( az * 5.0, 2.0 ) );
  c += band * ( uRiftEdge * smoothstep( 0.62, 0.8, n ) + uRift * smoothstep( 0.36, 0.2, n ) ) * 0.9;
  fragColor = vec4( min( c, vec3( 9.0 ) ), 1.0 );
}
`;

export const HAZE_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform mat4 uInvProj, uCamWorld;
uniform vec3 uCamPos, uFogCol, uHorizon, uRiftEdge, uKeyDir, uKeyCol;
uniform vec4 uAir;
uniform float uPulse;
in vec2 vUv;
layout(location = 0) out vec4 fragColor;
void main() {
  vec4 c = texture( tColor, vUv );
  float z = texture( tDepth, vUv ).r;
  if ( z > 0.0 ) {
    vec4 h = uInvProj * vec4( vUv * 2.0 - 1.0, 1.0, 1.0 );
    vec3 vd = h.xyz / h.w;
    vd *= z / max( 1e-6, -vd.z );
    float dist = length( vd );
    vec3 rd = mat3( uCamWorld ) * vd / max( dist, 1e-4 );
    // Exponential height fog, integrated in closed form.
    float b = uAir.y;
    float k = rd.y * b;
    float t = abs( k ) > 1e-5 ? ( 1.0 - exp( -k * dist ) ) / k : dist;
    float od = uAir.x * exp( -max( uCamPos.y, 0.0 ) * b ) * max( t, 0.0 );
    float f = 1.0 - exp( -od );
    float sun = pow( max( dot( rd, uKeyDir ), 0.0 ), 6.0 );
    float north = pow( max( -rd.z, 0.0 ), 4.0 );
    vec3 fog = uFogCol + uKeyCol * 0.035 * sun + uRiftEdge * ( 0.09 * north * ( 1.0 + 2.0 * uPulse ) );
    c.rgb = mix( c.rgb, fog, clamp( f, 0.0, 0.92 ) );
  }
  fragColor = c;
}
`;
