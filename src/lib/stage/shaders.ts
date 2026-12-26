/** Shared by the picture and the shadow: where a corner is, once its part and its body have moved. */
const PLACE = `
layout(location = 0) in vec3 place;
layout(location = 1) in uint part;
uniform sampler2D parts;
uniform mat4 bodies[32];
uniform vec3 low;
uniform float unit;
vec4 moved(out mat4 body, out vec4 paint) {
  paint = texelFetch(parts, ivec2(int(part), 0), 0);
  vec4 shift = texelFetch(parts, ivec2(int(part), 1), 0);
  body = bodies[int(shift.w)];
  return body * vec4(place * unit + low + shift.xyz, 1.0);
}`;

export const SOLID_VERTEX = `#version 300 es
precision highp float;
precision highp int;
${PLACE}
layout(location = 2) in vec3 normal;
layout(location = 3) in vec3 line;
uniform mat4 camera, light;
out vec3 n, w, l, s;
flat out vec4 colour;
void main() {
  mat4 body;
  vec4 p = moved(body, colour);
  w = p.xyz; n = mat3(body) * normal; l = line;
  s = (light * p).xyz * 0.5 + 0.5;
  gl_Position = camera * p;
}`;

const SHADE = `
uniform highp sampler2DShadow shade;
float lit(vec3 s, float blur) {
  if (any(lessThan(s.xy, vec2(0.0))) || any(greaterThan(s.xy, vec2(1.0)))) return 1.0;
  float sum = 0.0;
  for (int i = 0; i < 14; i++) {
    float a = float(i) * 2.399963, r = sqrt((float(i) + 0.5) / 14.0) * blur;
    sum += texture(shade, vec3(s.xy + vec2(cos(a), sin(a)) * r, s.z));
  }
  return sum / 14.0;
}`;

/**
 * Two looks. Drawn: a sheet of paper with ink lines. Made: the colour of the plastic, lit.
 * A part is made when it is real, or below the print plane.
 */
export const SOLID_FRAGMENT = `#version 300 es
precision highp float;
in vec3 n, w, l, s;
flat in vec4 colour;
uniform vec3 eye, sheet, ink, sun, glow;
uniform float plane, thick, night;
out vec4 dot_;
${SHADE}
void main() {
  vec3 N = normalize(n), V = normalize(eye - w);
  if (dot(N, V) < 0.0) N = -N;
  float key = max(dot(N, sun), 0.0);
  float shadow = key > 0.0 ? lit(s - vec3(0.0, 0.0, 0.0016), 0.0035) : 1.0;

  vec3 wide = fwidth(l), near = l / max(wide, 1e-5);
  float d = min(near.x, min(near.y, near.z));
  float line = (1.0 - smoothstep(thick - 0.6, thick + 0.6, d)) * clamp(1.9 - 5.0 * min(wide.x, min(wide.y, wide.z)), 0.0, 1.0);

  // drawn
  float tone = 0.90 + 0.10 * key * shadow + 0.03 * N.z;
  float rim = smoothstep(0.32, 0.06, abs(dot(N, V)));
  vec3 drawn = mix(sheet * mix(tone, 1.0 + 0.9 * (key * shadow), night), ink, max(line * 0.92, rim * 0.35));

  // made
  vec3 sky = mix(vec3(0.42, 0.40, 0.38), vec3(0.78, 0.80, 0.84), N.z * 0.5 + 0.5) * mix(1.0, 0.62, night);
  vec3 H = normalize(V + sun);
  float shine = pow(max(dot(N, H), 0.0), 46.0) * shadow, edge = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 base = colour.rgb;
  vec3 made = base * (sky + key * shadow * vec3(1.02, 0.97, 0.90) * 0.72) + shine * 0.16 + edge * vec3(0.07, 0.08, 0.09);
  made = mix(made, made * 0.45, line * 0.55);
  made = made / (1.0 + max(max(made.r, max(made.g, made.b)) - 0.86, 0.0) * 0.55);

  // Printed from the bed up, in layers.
  float under = step(w.z, plane);
  float real = max(colour.a, under);
  vec3 c = mix(drawn, pow(made, vec3(0.4545)), real);
  float seam = plane > 9000.0 ? 0.0 : (1.0 - colour.a) * smoothstep(1.6, 0.0, abs(w.z - plane));
  dot_ = vec4(mix(c, glow, seam), 1.0);
}`;

export const SHADOW_VERTEX = `#version 300 es
precision highp float;
precision highp int;
${PLACE}
uniform mat4 light;
void main() { mat4 body; vec4 paint; gl_Position = light * moved(body, paint); }`;

export const SHADOW_FRAGMENT = `#version 300 es
precision mediump float;
void main() {}`;

/** A display: black glass and lit dots. */
export const GLASS_VERTEX = `#version 300 es
precision highp float;
uniform mat4 camera, body;
uniform vec3 corner, across, down;
out vec2 at;
void main() {
  at = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  gl_Position = camera * body * vec4(corner + across * at.x + down * at.y, 1.0);
}`;

export const GLASS_FRAGMENT = `#version 300 es
precision mediump float;
in vec2 at;
uniform sampler2D dots;
out vec4 dot_;
void main() { dot_ = vec4(mix(vec3(0.02, 0.022, 0.026), vec3(0.93, 0.98, 1.0), texture(dots, at).r), 1.0); }`;

/** The table the robot stands on: nothing but its shadow, and a ruler that passes under a walking one. */
export const FLOOR_VERTEX = `#version 300 es
precision highp float;
uniform mat4 camera, light;
uniform vec4 floor_;
out vec3 w, s;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  w = vec3(floor_.xy + q * floor_.z, floor_.w);
  s = (light * vec4(w, 1.0)).xyz * 0.5 + 0.5;
  gl_Position = camera * vec4(w, 1.0);
}`;

export const FLOOR_FRAGMENT = `#version 300 es
precision highp float;
in vec3 w, s;
uniform vec4 floor_, ruler;
uniform vec3 ink, glow;
uniform float night, shadows;
out vec4 dot_;
${SHADE}
float tick(float x, float step_, float width) {
  float f = abs(fract(x / step_ + 0.5) - 0.5) * step_, a = fwidth(x);
  return (1.0 - smoothstep(width, width + a, f)) * clamp(1.0 - a / step_ * 2.0, 0.0, 1.0);
}
void main() {
  float d = length((w.xy - floor_.xy) / floor_.z), fade = smoothstep(1.0, 0.35, d);
  float shadow = 1.0 - lit(s - vec3(0.0, 0.0, 0.001), 0.02);
  float dark = shadow * fade * mix(0.17, 0.0, night) * shadows;
  float pool = (1.0 - shadow) * smoothstep(0.4, 0.0, d) * 0.2 * night * shadows;
  vec4 c = vec4(ink * 0.0, dark) + vec4(vec3(0.98, 0.94, 0.88) * pool, pool);
  if (ruler.w > 0.0) {
    float x = w.x + ruler.x, y = (w.y - ruler.y) * sign(ruler.y);
    float long_ = tick(x, 50.0, 0.45) * step(0.0, y) * step(y, 17.0), short_ = tick(x, 10.0, 0.3) * step(0.0, y) * step(y, 8.0);
    float bar = 1.0 - smoothstep(0.4, 0.4 + fwidth(y), abs(y));
    float near = ruler.w * smoothstep(1.0, 0.62, abs(w.x - floor_.x) / (floor_.z * 0.55));
    float mark = max(bar, max(long_, short_)) * near;
    float stride = tick(x, ruler.z, 0.9) * step(0.0, y) * step(y, 26.0) * near;
    c = mix(c, vec4(ink, 1.0), mark * 0.8);
    c = mix(c, vec4(glow, 1.0), stride);
  }
  dot_ = c;
}`;
