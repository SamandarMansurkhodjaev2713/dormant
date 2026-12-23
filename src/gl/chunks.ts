/** One paper, one wash, one light: every shader that shows bare sheet calls the same functions. */
export const PAPER = /* glsl */ `
uniform sampler2D uFibre;
uniform vec2 uRes;
uniform vec4 uView;     // centre x, centre y, pixels per unit, roll
uniform vec3 uTone;     // colour of the sheet this month
uniform vec2 uLamp;     // where the lamp leans
uniform float uGround;
uniform float uFlood;   // height the ink wash has run down to
uniform float uSoft;    // how far the sheet is out of focus
uniform float uTime;
uniform vec3 uAir;      // cloud, rain, night

vec2 toWorld(vec2 px) {
  vec2 q = (px - .5 * uRes) / uView.z;
  float c = cos(uView.w), s = sin(uView.w);
  return uView.xy + vec2(c * q.x - s * q.y, s * q.x + c * q.y);
}
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return .5 * noise(p) + .25 * noise(p * 2.03 + 7.1) + .125 * noise(p * 4.1 + 3.7) + .0625 * noise(p * 8.3); }

// xy: slope, z: height. Real fibres under the lens; from further away a grain that keeps its size.
vec3 fibre(vec2 w) {
  float close = smoothstep(26., 80., uView.z * 900. / uRes.y);
  vec3 near = texture(uFibre, w * .19, uSoft).xyz;
  float level = log2(max(uView.z, .001) / 40.);
  float k = exp2(floor(level)) * .09;
  vec3 far = mix(texture(uFibre, w * k).xyz, texture(uFibre, w * k * 2. + .37).xyz, fract(level));
  vec3 n = mix(far, near, close);
  return vec3((n.xy * 2. - 1.) * mix(.5, 1., close), n.z);
}
vec3 sheet(vec2 w, vec3 f, vec2 px) {
  vec2 q = px / uRes - .5;
  float pool = 1.05 - .20 * dot(q - uLamp * .4, q - uLamp * .4) * 2.2;
  float ray = dot(f.xy, normalize(uLamp + vec2(-.7, .8)));
  return uTone * pool * (1. + ray * .17 + (f.z - .5) * .05);
}
float groundAt(float x) { return uGround + sin(x * .3) * .5 + sin(x * .071 + 1.) * .5; }
float washAt(vec2 w, vec3 f) {
  float torn = fbm(w * vec2(.9, .5)) - .47;
  float top = smoothstep(.35, -.35, w.y - groundAt(w.x) + torn * 1.3 + (f.z - .5) * .5);
  float finger = 1.9 * noise(vec2(w.x * .85, 1.)) + .5 * noise(vec2(w.x * 3.1, 5.)) + torn * .8;
  return top * smoothstep(-.035, .035, w.y - uFlood + finger - 1.2 + (f.z - .5) * .25);
}
vec3 soilAt(vec2 w, vec3 f) {
  float d = groundAt(w.x) - w.y;
  float layer = d + 5. * fbm(w * .045);
  vec3 c = mix(vec3(.066, .096, .087), vec3(.108, .150, .136), smoothstep(6., 34., layer));
  c = mix(c, vec3(.142, .180, .168), smoothstep(62., 92., layer));
  float bloom = fbm(w * .16 + 3.);
  c *= .80 + .55 * bloom;
  c *= 1. + (f.z - .5) * .34 + dot(f.xy, vec2(-.6, .7)) * .14;
  return c;
}
vec3 GREEN = vec3(.56, .72, .30);
vec3 GOUACHE = vec3(.87, .905, .875);
vec3 INK = vec3(.062, .098, .090);
vec3 LEAD = vec3(.335, .385, .372);
`;

export const FULL = /* glsl */ `
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0., 1.); }
`;
