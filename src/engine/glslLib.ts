/* Shared GLSL library: noise, curl, SDFs, blackbody and the high level "pyro" generators. */
export const GLSL_LIB = /* glsl */ `
#define PI 3.14159265359
#define TAU 6.28318530718

uvec3 pcg3d(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec3 hash33(vec3 p) {
  uvec3 q = pcg3d(uvec3(ivec3(floor(p))));
  return vec3(q) * (2.0 / 4294967295.0) - 1.0;
}
vec4 rand4(vec3 s) {
  uvec3 a = pcg3d(floatBitsToUint(s));
  uvec3 b = pcg3d(a + 1013u);
  return vec4(float(a.x), float(a.y), float(a.z), float(b.x)) * (1.0 / 4294967295.0);
}
vec3 sphereDir(vec2 u) {
  float z = u.x * 2.0 - 1.0;
  float a = u.y * TAU;
  float r = sqrt(max(1.0 - z * z, 0.0));
  return vec3(r * cos(a), z, r * sin(a));
}

float gnoise(vec3 x) {
  vec3 i = floor(x);
  vec3 w = fract(x);
  vec3 u = w * w * w * (w * (w * 6.0 - 15.0) + 10.0);
  float va = dot(hash33(i), w);
  float vb = dot(hash33(i + vec3(1.0, 0.0, 0.0)), w - vec3(1.0, 0.0, 0.0));
  float vc = dot(hash33(i + vec3(0.0, 1.0, 0.0)), w - vec3(0.0, 1.0, 0.0));
  float vd = dot(hash33(i + vec3(1.0, 1.0, 0.0)), w - vec3(1.0, 1.0, 0.0));
  float ve = dot(hash33(i + vec3(0.0, 0.0, 1.0)), w - vec3(0.0, 0.0, 1.0));
  float vf = dot(hash33(i + vec3(1.0, 0.0, 1.0)), w - vec3(1.0, 0.0, 1.0));
  float vg = dot(hash33(i + vec3(0.0, 1.0, 1.0)), w - vec3(0.0, 1.0, 1.0));
  float vh = dot(hash33(i + vec3(1.0, 1.0, 1.0)), w - vec3(1.0, 1.0, 1.0));
  return mix(mix(mix(va, vb, u.x), mix(vc, vd, u.x), u.y), mix(mix(ve, vf, u.x), mix(vg, vh, u.x), u.y), u.z);
}

// gradient noise with analytic derivatives (value, d/dx, d/dy, d/dz)
vec4 noised(vec3 x) {
  vec3 i = floor(x);
  vec3 w = fract(x);
  vec3 u = w * w * w * (w * (w * 6.0 - 15.0) + 10.0);
  vec3 du = 30.0 * w * w * (w * (w - 2.0) + 1.0);
  vec3 ga = hash33(i + vec3(0.0, 0.0, 0.0));
  vec3 gb = hash33(i + vec3(1.0, 0.0, 0.0));
  vec3 gc = hash33(i + vec3(0.0, 1.0, 0.0));
  vec3 gd = hash33(i + vec3(1.0, 1.0, 0.0));
  vec3 ge = hash33(i + vec3(0.0, 0.0, 1.0));
  vec3 gf = hash33(i + vec3(1.0, 0.0, 1.0));
  vec3 gg = hash33(i + vec3(0.0, 1.0, 1.0));
  vec3 gh = hash33(i + vec3(1.0, 1.0, 1.0));
  float va = dot(ga, w - vec3(0.0, 0.0, 0.0));
  float vb = dot(gb, w - vec3(1.0, 0.0, 0.0));
  float vc2 = dot(gc, w - vec3(0.0, 1.0, 0.0));
  float vd = dot(gd, w - vec3(1.0, 1.0, 0.0));
  float ve = dot(ge, w - vec3(0.0, 0.0, 1.0));
  float vf = dot(gf, w - vec3(1.0, 0.0, 1.0));
  float vg = dot(gg, w - vec3(0.0, 1.0, 1.0));
  float vh = dot(gh, w - vec3(1.0, 1.0, 1.0));
  float v = va + u.x * (vb - va) + u.y * (vc2 - va) + u.z * (ve - va)
    + u.x * u.y * (va - vb - vc2 + vd) + u.y * u.z * (va - vc2 - ve + vg) + u.z * u.x * (va - vb - ve + vf)
    + (-va + vb + vc2 - vd + ve - vf - vg + vh) * u.x * u.y * u.z;
  vec3 d = ga + u.x * (gb - ga) + u.y * (gc - ga) + u.z * (ge - ga)
    + u.x * u.y * (ga - gb - gc + gd) + u.y * u.z * (ga - gc - ge + gg) + u.z * u.x * (ga - gb - ge + gf)
    + (-ga + gb + gc - gd + ge - gf - gg + gh) * u.x * u.y * u.z
    + du * (vec3(vb, vc2, ve) - va + u.yzx * vec3(va - vb - vc2 + vd, va - vc2 - ve + vg, va - vb - ve + vf)
    + u.zxy * vec3(va - vb - ve + vf, va - vb - vc2 + vd, va - vc2 - ve + vg)
    + u.yzx * u.zxy * (-va + vb + vc2 - vd + ve - vf - vg + vh));
  return vec4(v, d);
}

const mat3 ROT = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);

// mode: 0 fbm, 1 billow, 2 ridged. Result ~[0,1]
float fbm(vec3 p, int oct, float lac, float gain, int mode) {
  float a = 1.0, s = 0.0, nrm = 0.0;
  for (int i = 0; i < 8; i++) {
    if (i >= oct) break;
    float n = gnoise(p);
    if (mode == 1) n = abs(n) * 2.0 - 0.55;
    else if (mode == 2) { float r = 1.0 - min(abs(n) * 1.7, 1.0); n = r * r * 2.0 - 0.7; }
    s += a * n; nrm += a;
    p = ROT * p * lac + vec3(1.7, 9.2, 5.3);
    a *= gain;
  }
  float g = mode == 0 ? 1.7 : 1.45;
  return clamp(0.5 + 0.5 * (s / max(nrm, 1e-4)) * g, 0.0, 1.0);
}

vec3 curlN(vec3 p) {
  vec4 a = noised(p);
  vec4 b = noised(p + vec3(31.416, -47.853, 12.793));
  vec4 c = noised(p + vec3(-233.2, 71.7, 99.1));
  return vec3(c.z - b.w, a.w - c.y, b.y - a.z);
}
vec3 curlFbm(vec3 p, int oct, float lac, float gain) {
  vec3 s = vec3(0.0);
  float a = 1.0, nrm = 0.0;
  for (int i = 0; i < 4; i++) {
    if (i >= oct) break;
    s += a * curlN(p);
    nrm += a;
    p = p * lac + vec3(3.1, 7.7, 1.3);
    a *= gain;
  }
  return s / max(nrm, 1e-4);
}

vec2 worley(vec3 p, float jit) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for (int z = -1; z <= 1; z++)
  for (int y = -1; y <= 1; y++)
  for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 o = hash33(i + g) * 0.5 + 0.5;
    vec3 r = g + 0.5 + (o - 0.5) * jit - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  }
  return sqrt(vec2(d1, d2));
}

float sdiv(float a, float b) { return abs(b) < 1e-6 ? 0.0 : a / b; }
float sstep(float x, float e0, float e1) {
  float dd = e1 - e0;
  if (abs(dd) < 1e-6) dd = 1e-6;
  float t = clamp((x - e0) / dd, 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}
float smin(float a, float b, float k) { k = max(k, 1e-4); float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }

float sdBox(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
float sdTorus(vec3 p, float R, float r) { vec2 q = vec2(length(p.xz) - R, p.y); return length(q) - r; }
float sdCylinder(vec3 p, float r, float h) { vec2 d = abs(vec2(length(p.xz), p.y)) - vec2(r, h); return min(max(d.x, d.y), 0.0) + length(max(d, vec2(0.0))); }
float sdCapsule(vec3 p, float r, float h) { p.y -= clamp(p.y, -h, h); return length(p) - r; }
float sdTaper(vec3 p, float r0, float r1, float h) {
  float hh = clamp(p.y / max(h, 1e-4), 0.0, 1.0);
  float d = length(p.xz) - mix(r0, r1, hh);
  return max(d, max(-p.y, p.y - h));
}

vec3 rotInv(vec3 p, vec3 deg) {
  vec3 a = -deg * (PI / 180.0);
  float c = cos(a.z), s = sin(a.z);
  p = vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z);
  c = cos(a.y); s = sin(a.y);
  p = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
  c = cos(a.x); s = sin(a.x);
  p = vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
  return p;
}

float easeFn(float x, int type) {
  x = clamp(x, 0.0, 1.0);
  if (type == 0) return x * x * (3.0 - 2.0 * x);
  if (type == 1) return x * x;
  if (type == 2) return 1.0 - (1.0 - x) * (1.0 - x);
  if (type == 3) return x * x * x;
  if (type == 4) { float y = 1.0 - x; return 1.0 - y * y * y; }
  if (type == 5) return x < 0.5 ? 4.0 * x * x * x : 1.0 - pow(-2.0 * x + 2.0, 3.0) * 0.5;
  return x >= 1.0 ? 1.0 : 1.0 - pow(2.0, -10.0 * x);
}
float envelopeFn(float t, float delay, float attack, float hold, float decay) {
  float x = t - delay;
  if (x < 0.0) return 0.0;
  if (x < attack) { float k = x / max(attack, 1e-4); return k * k * (3.0 - 2.0 * k); }
  x -= attack;
  if (x < hold) return 1.0;
  return exp(-(x - hold) / max(decay, 1e-3));
}

// Blackbody radiation colour (linear RGB), K in kelvin
vec3 blackbody(float K) {
  float t = clamp(K, 800.0, 12000.0) / 100.0;
  vec3 c;
  c.r = t <= 66.0 ? 1.0 : clamp(1.292936186 * pow(max(t - 60.0, 1.0), -0.1332047592), 0.0, 1.0);
  c.g = t <= 66.0 ? clamp(0.3900815788 * log(t) - 0.6318414438, 0.0, 1.0) : clamp(1.129890861 * pow(max(t - 60.0, 1.0), -0.0755148492), 0.0, 1.0);
  c.b = t >= 66.0 ? 1.0 : (t <= 19.0 ? 0.0 : clamp(0.5432067891 * log(max(t - 10.0, 1.0)) - 1.19625408914, 0.0, 1.0));
  return pow(c, vec3(2.2));
}

float hgPhase(float c, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (4.0 * PI * pow(max(1.0 + g2 - 2.0 * g * c, 1e-3), 1.5));
}

/* ------------------------------------------------------------------ */
/*  Pyro generators                                                    */
/* ------------------------------------------------------------------ */

void fx_fireball(vec3 P, float t, vec3 C, float R, float grow, float rise, float turb, float freq,
                 float burn, float soot, float squash, float seed, int lod, out float dens, out float heat) {
  t = max(t, 0.0);
  burn = max(burn, 0.05);
  float e = 1.0 - exp(-t * grow);
  float r = R * (0.10 + 0.90 * pow(e, 0.65)) * (1.0 + 0.05 * min(t, 12.0));
  float lift = rise * (1.0 - exp(-t * 0.5));
  vec3 q = P - (C + vec3(0.0, lift + r * 0.2, 0.0));
  q.y /= max(squash, 0.1);
  vec3 s = q / r;
  vec3 sd3 = vec3(seed, seed * 0.37, seed * 0.71);
  vec3 w = curlN(s * 0.85 + sd3 + vec3(0.0, -t * 0.22, 0.0)) * 0.6;
  if (lod < 2) w += curlN(s * 1.9 + sd3 * 1.3 + vec3(0.0, -t * 0.5, 0.0)) * 0.28;
  s += w * turb;
  float sd = length(s) - 1.0;
  int oct = lod >= 2 ? 3 : (lod == 1 ? 4 : 6);
  float n = fbm(s * freq + sd3 * 3.1 + vec3(0.0, -t * 0.5, 0.0), oct, 2.1, 0.5, 1);
  float d = sd - (n - 0.5) * 1.1;
  float fuel = exp(-t / burn);
  float body = smoothstep(0.25, -0.55, d);
  float hot = smoothstep(0.35, -0.45, d + 0.55 * (1.0 - fuel));
  float alive = 1.0 - smoothstep(burn * 1.2, burn * 4.0, t);
  heat = clamp(hot * (0.35 + 0.8 * fuel) * mix(0.8, 1.25, n) * alive, 0.0, 1.0);
  float fade = 1.0 - smoothstep(max(burn * 3.0, 2.5), max(burn * 10.0, 8.0), t);
  dens = body * (0.25 + soot * 1.1) * fade * mix(0.7, 1.2, n) * (1.0 - 0.6 * heat);
}

void fx_flame(vec3 P, float t, vec3 B, float H, float R0, float turb, float speed, float freq, float seed,
              int lod, out float dens, out float heat, out float core) {
  vec3 q = P - B;
  float h = q.y / max(H, 0.05);
  vec3 sd3 = vec3(seed * 3.7, seed * 1.3, seed * 2.9);
  vec3 adv = vec3(0.0, -t * speed, 0.0);
  vec3 w = curlN(vec3(q.x, q.y * 0.7, q.z) * freq * 0.55 + adv * 0.45 + sd3);
  float hc = clamp(h, 0.0, 1.5);
  q.xz += w.xz * turb * R0 * (0.15 + 1.5 * hc * hc);
  float prof = pow(clamp(1.0 - h, 0.0, 1.0), 0.7);
  float rad = R0 * (0.3 + 0.7 * prof);
  float rr = length(q.xz);
  int oct = lod >= 2 ? 3 : 5;
  float n = fbm(vec3(q.x, q.y + adv.y, q.z) * freq * 1.8 + sd3 * 2.0, oct, 2.0, 0.55, 0);
  float d = (rr - rad) / max(R0, 0.01);
  d += (n - 0.5) * (0.8 + 0.9 * h);
  float body = smoothstep(0.3, -0.4, d);
  body *= smoothstep(-0.05, 0.08, h) * (1.0 - smoothstep(0.5 + 0.35 * n, 1.05, h));
  heat = body * mix(1.0, 0.32, smoothstep(0.0, 1.0, h));
  core = body * (1.0 - smoothstep(0.0, 0.3, h)) * smoothstep(0.1, -0.5, d);
  float smk = smoothstep(0.6, 1.3, h) * smoothstep(1.9, 1.0, h);
  dens = smk * smoothstep(0.3, -0.5, d + (n - 0.5)) * 0.25 + body * 0.06;
}

void fx_plume(vec3 P, float t, vec3 B, float R0, float spread, float rise, float turb, float freq, vec3 wind,
              float seed, int lod, out float dens) {
  vec3 q = P - B;
  float h = max(q.y, 0.0);
  float age = h / max(rise, 0.1);
  vec3 sd3 = vec3(seed * 3.7, seed * 1.3, seed * 2.9);
  q.xz -= wind.xz * age * (0.5 + 0.1 * age);
  float rad = R0 + spread * pow(h, 0.9);
  vec3 pos = vec3(q.x, q.y - t * rise, q.z);
  vec3 w = curlN(pos * freq * 0.45 + sd3) * 0.55;
  if (lod < 2) w += curlN(pos * freq * 1.1 + sd3 * 1.7) * 0.25;
  vec2 sxz = q.xz + w.xz * turb * rad * min(1.0 + 0.25 * age, 3.0);
  float rr = length(sxz) / rad;
  int oct = lod >= 2 ? 3 : (lod == 1 ? 4 : 5);
  float n = fbm(vec3(sxz.x, pos.y, sxz.y) * freq + sd3 * 2.0, oct, 2.0, 0.52, 1);
  float d = rr - 1.0 - (n - 0.5) * 1.3;
  float body = smoothstep(0.35, -0.65, d);
  float vert = smoothstep(-0.1, 0.5, h) * exp(-age * 0.08);
  dens = body * vert * mix(0.6, 1.2, n);
}

void fx_shock(vec3 P, float t, vec3 C, float R, float speed, float thick, float H, int mode, float seed,
              int lod, out float dens) {
  vec3 q = P - C;
  t = max(t, 0.0);
  float rr = mode == 0 ? length(q) : length(q.xz);
  float rad = R * (1.0 - exp(-t * speed));
  float k = (rr - rad) / max(thick, 0.05);
  float shell = exp(-k * k);
  float vert = 1.0;
  if (mode == 1) vert = exp(-max(q.y, 0.0) / max(H, 0.05)) * smoothstep(-0.3, 0.1, q.y);
  vec3 sd3 = vec3(seed * 3.1, seed * 1.7, seed * 0.9);
  float n = fbm(q * 0.9 + sd3 + vec3(0.0, -t * 0.3, 0.0), lod >= 2 ? 2 : 4, 2.1, 0.5, 1);
  float fade = exp(-t * 0.55) * smoothstep(0.0, 0.05, t);
  dens = shell * vert * smoothstep(0.15, 0.85, n) * fade;
}
`;
