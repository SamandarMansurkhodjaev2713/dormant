/** One paper, one wash, one light: every shader that shows bare sheet calls the same functions. */
export const PAPER = /* glsl */ `
uniform sampler2D uFibre;
uniform sampler2D uCrumb;  // clods of soil: slope, height, and which clod it is
uniform vec2 uRes;
uniform vec4 uView;     // centre x, centre y, pixels per unit, roll
uniform vec3 uTone;     // colour of the sheet this month
uniform vec2 uLamp;     // where the lamp leans
uniform float uGround;
uniform float uFlood;   // height the ink wash has run down to
uniform float uSoft;    // how far the sheet is out of focus
uniform float uTime;
uniform vec3 uAir;      // cloud, rain, night
uniform vec3 uPigment;  // colour of this plant's flower
uniform vec4 uBloom;    // where that colour runs out from, how far it has run, and its weight
uniform float uDrain;   // height it has drained down to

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
/* The one day in colour: the paint of the flower lets go of its petals and takes the whole sheet. */
float floodAt(vec2 w, vec3 f) {
  if (uBloom.w <= 0.) return 0.;
  float slow = fbm(w * .075 + 3.) - .45, quick = fbm(w * .5) - .45;
  float ring = uBloom.z - length((w - uBloom.xy) * vec2(1., 1.12)) + slow * 26. + quick * 3.4 + (f.z - .5) * .7;
  // it sinks as one slack line, lower where the sheet is slack
  float finger = noise(vec2(w.x * .05, 4.)) * 11. + noise(vec2(w.x * .19, 9.)) * 2.4 + quick * 1.3;
  return smoothstep(-.35, .35, ring) * smoothstep(-.35, .35, uDrain - w.y + finger);
}
vec3 floodOn(vec3 c, vec2 w, vec3 f, float a) {
  if (a <= 0.) return c;
  // wet paint is never flat: it pools, it runs back into itself, and it settles between the fibres
  float pool = fbm(w * .06 + 11.), back = fbm(w * .19 + vec2(7., 2.) + pool * 2.4);
  vec3 p = uPigment * mix(1.16, .70, smoothstep(.22, .72, pool)) * (1. - .20 * smoothstep(.46, .54, back) * smoothstep(.62, .54, back));
  p *= 1. + (f.z - .5) * .26 + dot(f.xy, vec2(-.6, .7)) * .12;
  float rim = a * (1. - a) * 4.;
  return mix(c, p, a * .97 * uBloom.w) * (1. - rim * .34);
}
vec3 sheet(vec2 w, vec3 f, vec2 px) {
  vec2 q = px / uRes - .5;
  float pool = 1.05 - .20 * dot(q - uLamp * .4, q - uLamp * .4) * 2.2;
  float ray = dot(f.xy, normalize(uLamp + vec2(-.7, .8)));
  vec3 c = uTone * pool * (1. + ray * .17 + (f.z - .5) * .05);
  return floodOn(c, w, f, floodAt(w, f)) * mix(1., pool, step(.001, uBloom.w) * .3);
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
  // Clods at two sizes, turned against each other so nobody finds the seam. The lens never tilts, so the level is known
  const vec2 A = vec2(.93937, .34290), B = vec2(.29628, .95510);
  float unit = uView.z / float(textureSize(uCrumb, 0).x), near = smoothstep(4., 16., uView.z * 900. / uRes.y);
  vec4 b = textureLod(uCrumb, vec2(w.x * A.x - w.y * A.y, w.x * A.y + w.y * A.x) * .0263, max(0., log2(.0263 / unit)));
  vec4 m = textureLod(uCrumb, vec2(w.x * B.x - w.y * B.y, w.x * B.y + w.y * B.x) * .0692 + vec2(.37, .63), max(0., log2(.0692 / unit)));
  vec2 g = b.xy * 4. - 2., k = m.xy * 4. - 2.;
  g = vec2(g.x * A.x + g.y * A.y, g.y * A.x - g.x * A.y) + .6 * vec2(k.x * B.x + k.y * B.y, k.y * B.x - k.x * B.y);
  // loose in some places, trodden together in others, and wet where water has just gone down
  float open = (.35 + .65 * smoothstep(.30, .60, fbm(w * .1 + 40.))) * (.45 + .55 * near), damp = fbm(w * vec2(.055, .075) + 3.);
  float lit = dot(g, normalize(uLamp + vec2(-.7, .8))) * open;
  c *= 1. + open * (-.58 + 1.25 * smoothstep(.05, .80, b.z * .72 + m.z * .42));
  c *= (1. + clamp(lit * .9, -.7, 1.3)) * (1. + open * (b.w - .5) * .35) * (.80 + .66 * damp);
  c += vec3(.62, .72, .68) * .32 * smoothstep(.62, 1.25, lit) * smoothstep(.36, .56, damp);
  return c * (1. + (f.z - .5) * .20 + dot(f.xy, vec2(-.6, .7)) * .10);
}
// everything before the flower is coloured so thinly that it hardly counts as colour
vec3 GREEN = vec3(.66, .735, .555);
vec3 GOUACHE = vec3(.87, .905, .875);
vec3 INK = vec3(.062, .098, .090);
vec3 LEAD = vec3(.262, .308, .297);
`;

export const HUSH = /* glsl */ `
uniform float uHush; uniform vec4 uQuiet;
// a plate is left unfinished where its caption goes
float hush(vec2 px) {
  vec2 b = abs(px - uQuiet.xy) - uQuiet.zw;
  float d = length(max(b, 0.)) + min(max(b.x, b.y), 0.), unit = uRes.y * .001;
  // lines stop short of the words by uneven amounts, and never run into them
  float torn = -noise(px / unit * .013) * 46. - noise(px / unit * .11) * 20.;
  float room = uHush * (1. - smoothstep(8. * unit, 26. * unit, d + torn * unit));
  return 1. - room * .96;
}
// where words are written over the soil the lamp does not reach it
float lee(vec2 px) {
  vec2 b = abs(px - uQuiet.xy) - uQuiet.zw;
  float d = length(max(b, 0.)) + min(max(b.x, b.y), 0.), unit = uRes.y * .001;
  return uHush * (1. - smoothstep(-20. * unit, 120. * unit, d));
}
`;

export const FULL = /* glsl */ `
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0., 1.); }
`;
