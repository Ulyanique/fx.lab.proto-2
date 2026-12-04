import * as THREE from 'three';
import { GLSL_LIB } from './glslLib';
import type { ParticleProgram } from './compile';
import type { GraphNode } from './types';
import type { Shared } from './volume';
import { getDef } from './nodes';

export interface ParticleInst {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  prog: ParticleProgram;
  buf: Float32Array;
  renderId: string;
  count: number;
}

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LIGHT_UNIFORMS = /* glsl */ `
uniform vec3 u_keyDir;
uniform vec3 u_keyCol;
uniform vec3 u_ambSky;
uniform vec3 u_ambGnd;
uniform vec4 u_fireP;
uniform vec3 u_fireC;
`;

function vertex(prog: ParticleProgram, shape: string): string {
  const c = prog.renderCtx;
  const fnum = (id: string) => c.f(id);
  const spark = shape === 'spark';
  const debris = shape === 'debris';
  let body: string;
  if (spark) {
    body = `
  vec3 tail = p - v * ${fnum('stretch')};
  vec4 ca = projectionMatrix * (viewMatrix * vec4(p, 1.0));
  vec4 cb = projectionMatrix * (viewMatrix * vec4(tail, 1.0));
  if (ca.w < 0.05 || cb.w < 0.05) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 sa = ca.xy / ca.w;
  vec2 sb = cb.xy / cb.w;
  float asp = u_res.x / u_res.y;
  vec2 dd = (sb - sa) * vec2(asp, 1.0);
  float dl = length(dd);
  vec2 dn = dl > 1e-6 ? dd / dl : vec2(1.0, 0.0);
  vec2 pn = vec2(-dn.y, dn.x);
  float hw0 = sz * projectionMatrix[1][1] / ca.w * 0.5;
  float hw = max(hw0, 1.6 / u_res.y);
  float energy = clamp(hw0 / hw, 0.0, 1.0);
  float Ls = dl / hw;
  float along = position.x < 0.0 ? -1.0 : Ls + 1.0;
  vec2 ndc = mix(sa, sb, position.x * 0.5 + 0.5) + ((dn * position.x + pn * position.y) * hw) / vec2(asp, 1.0);
  gl_Position = vec4(ndc, ca.z / ca.w, 1.0);
  vUv = vec2(along, position.y);
  vAux = vec4(Ls, energy, rnd.x, u);
  vCol = vec4(rc * flick, fade);
`;
  } else if (debris) {
    body = `
  vec4 r3 = rand4(rnd.xyz * 53.0 + 2.0);
  vec3 ax = normalize(r3.xyz * 2.0 - 1.0 + vec3(1e-3));
  float ang = rnd.w * TAU + ${fnum('spin')} * age * (0.5 + r3.w * 2.0);
  float cs = cos(ang);
  float sn = sin(ang);
  float oc = 1.0 - cs;
  mat3 Rm = mat3(
    oc * ax.x * ax.x + cs, oc * ax.x * ax.y + ax.z * sn, oc * ax.z * ax.x - ax.y * sn,
    oc * ax.x * ax.y - ax.z * sn, oc * ax.y * ax.y + cs, oc * ax.y * ax.z + ax.x * sn,
    oc * ax.z * ax.x + ax.y * sn, oc * ax.y * ax.z - ax.x * sn, oc * ax.z * ax.z + cs);
  vec3 sc = vec3(1.0, 0.55 + 0.9 * r3.x, 0.5 + 0.8 * r3.y);
  float shrink = smoothstep(0.0, 0.12, 1.0 - u);
  vWorld = p + Rm * (position * sc * sz * shrink);
  vNrm = Rm * normal;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  vCol = vec4(rc * flick, 1.0);
  vAlb = ${c.v3('albedo')};
`;
  } else {
    // point / smoke billboards
    body = `
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float rot = rnd.w * TAU + ${fnum('spin')} * age * (rnd.x * 2.0 - 1.0) * 0.5;
  vec2 cr = vec2(cos(rot), sin(rot));
  vec2 cq = vec2(position.x * cr.x - position.y * cr.y, position.x * cr.y + position.y * cr.x);
  float dist = max(-mv.z, 1e-3);
  float ndcR = sz * 0.5 * projectionMatrix[1][1] / dist;
  float minR = 1.4 / u_res.y;
  float scl = ${shape === 'point' ? 'max(1.0, minR / max(ndcR, 1e-6))' : '1.0'};
  mv.xy += cq * sz * 0.5 * scl;
  gl_Position = projectionMatrix * mv;
  vUv = position.xy;
  vAux = vec4(rnd.x, u, 1.0 / (scl * scl), 0.0);
  vCol = vec4(rc * flick, fade);
  vWorld = p;
`;
  }

  const main = `
  vec4 R0 = aSeed;
  ${prog.emitCode}
  vUv = vec2(0.0); vCol = vec4(0.0); vAux = vec4(0.0); vWorld = vec3(0.0); vNrm = vec3(0.0, 1.0, 0.0); vAlb = vec3(0.0);
  if (alive < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  ${prog.simCode}
  float u = clamp(age / life, 0.0, 1.0);
  float fade = smoothstep(0.0, max(${fnum('fadeIn')}, 1e-3), u) * (1.0 - smoothstep(1.0 - ${fnum('fadeOut')}, 1.0, u)) * ${fnum('opacity')};
  float sz = ${fnum('size')} * (1.0 + (rnd.z * 2.0 - 1.0) * ${fnum('sizeVar')}) * mix(1.0, ${fnum('grow')}, u);
  float flick = 1.0 - ${fnum('flicker')} * (0.5 + 0.5 * sin(T * (18.0 + 30.0 * rnd.x) + rnd.y * TAU));
  vec3 rc = ${c.ramp('colors', 'u')} * ${fnum('intensity')};
  ${body}`;
  return /* glsl */ `
attribute vec4 aSeed;
varying vec2 vUv;
varying vec4 vCol;
varying vec4 vAux;
varying vec3 vWorld;
varying vec3 vNrm;
varying vec3 vAlb;
uniform vec4 u_p[${prog.table.vec4Count}];
uniform float u_time;
uniform float u_age;
uniform vec2 u_res;
${GLSL_LIB}
${prog.funcs}
void main() {
${main}
}
`;
}

function fragment(shape: string, additive: boolean, lit: string): string {
  const out = (rgb: string, a: string) =>
    additive ? `gl_FragColor = vec4((${rgb}) * (${a}), 1.0);` : `gl_FragColor = vec4((${rgb}) * (${a}), ${a});`;
  if (shape === 'spark') {
    return /* glsl */ `
varying vec2 vUv; varying vec4 vCol; varying vec4 vAux;
void main() {
  float Ls = vAux.x;
  float q = clamp(vUv.x, 0.0, Ls);
  vec2 dv = vec2(vUv.x - q, vUv.y);
  float r2 = dot(dv, dv);
  float core = exp(-r2 * 3.0) * (1.0 - smoothstep(0.7, 1.0, sqrt(r2)));
  float along = Ls > 1e-3 ? mix(0.0, 1.0, pow(1.0 - q / Ls, 1.5)) : 1.0;
  float hot = exp(-r2 * 14.0);
  vec3 c = min(vCol.rgb * (core * along + hot * 0.8 * along), vec3(14.0));
  ${out('c', 'vCol.a * vAux.y')}
}`;
  }
  if (shape === 'point') {
    return /* glsl */ `
varying vec2 vUv; varying vec4 vCol; varying vec4 vAux;
void main() {
  float r2 = dot(vUv, vUv);
  if (r2 > 1.0) discard;
  float g = exp(-r2 * 5.0) * (1.0 - r2) + exp(-r2 * 28.0) * 0.8;
  ${out('min(vCol.rgb * g, vec3(14.0))', 'vCol.a * vAux.z')}
}`;
  }
  if (shape === 'smoke') {
    return /* glsl */ `
varying vec2 vUv; varying vec4 vCol; varying vec4 vAux; varying vec3 vWorld;
${LIGHT_UNIFORMS}
${GLSL_LIB}
void main() {
  float r2 = dot(vUv, vUv);
  if (r2 >= 1.0) discard;
  vec3 np = vec3(vUv * 1.7, vAux.x * 7.3 + vAux.y * 1.6);
  float n = fbm(np + vec3(3.0), 4, 2.0, 0.5, 1);
  float edge = 1.0 - r2;
  float a = smoothstep(0.0, 0.55, edge * (0.25 + 1.5 * n));
  vec3 nrm = normalize(vec3(vUv * 0.85, sqrt(max(1.0 - r2, 0.04))) + vec3(gnoise(np * 2.0), gnoise(np * 2.0 + 7.0), 0.0) * 0.3);
  vec3 L = normalize((viewMatrix * vec4(u_keyDir, 0.0)).xyz);
  float nl = dot(nrm, L) * 0.5 + 0.5;
  vec3 toF = u_fireP.xyz - vWorld;
  float d2 = dot(toF, toF);
  vec3 fireL = u_fireC / (1.0 + d2 * u_fireP.w);
  vec3 amb = mix(u_ambGnd, u_ambSky, clamp(0.5 + nrm.y * 0.5, 0.0, 1.0));
  vec3 light = u_keyCol * nl * nl * 1.4 + amb + fireL * (0.35 + 0.65 * (0.5 + 0.5 * nrm.z));
  vec3 col = vCol.rgb * mix(vec3(1.0), light, ${lit});
  float al = a * vCol.a;
  ${out('col', 'al')}
}`;
  }
  // debris
  return /* glsl */ `
varying vec4 vCol; varying vec3 vWorld; varying vec3 vNrm; varying vec3 vAlb;
${LIGHT_UNIFORMS}
void main() {
  vec3 N = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  if (dot(N, vNrm) < 0.0) N = -N;
  float nl = max(dot(N, u_keyDir), 0.0);
  vec3 toF = u_fireP.xyz - vWorld;
  float d2 = dot(toF, toF);
  float fl = max(dot(N, normalize(toF + vec3(1e-4))), 0.0);
  vec3 fireL = u_fireC * (0.25 + 0.75 * fl) / (1.0 + d2 * u_fireP.w);
  vec3 amb = mix(u_ambGnd, u_ambSky, N.y * 0.5 + 0.5);
  vec3 col = vAlb * (u_keyCol * nl + amb + fireL) + vCol.rgb;
  gl_FragColor = vec4(col, 1.0);
}`;
}

export function buildParticles(prog: ParticleProgram, shared: Shared): ParticleInst {
  const rp = prog.render.params;
  const shape = String(rp.shape ?? 'spark');
  const additive = shape === 'debris' ? false : String(rp.blend ?? 'add') === 'add';
  const count = Math.max(1, Math.min(200000, Math.round(Number(prog.emitter.params.count ?? 1000))));
  const rng = mulberry32(Math.round(Number(prog.emitter.params.seed ?? 0)) * 9973 + 17);

  let base: THREE.BufferGeometry;
  if (shape === 'debris') {
    base = new THREE.DodecahedronGeometry(0.5, 0);
  } else {
    base = new THREE.BufferGeometry();
    base.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    base.setIndex([0, 1, 2, 0, 2, 3]);
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.attributes.position = base.attributes.position;
  if (base.attributes.normal) geo.attributes.normal = base.attributes.normal;
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = 0.0005 + rng() * 0.999;
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  geo.instanceCount = count;

  const vs = vertex(prog, shape);
  const buf = prog.table.makeBuffer();
  const lit = Math.max(0, Math.min(1, Number(rp.lit ?? 0.8))).toFixed(3);
  const mat = new THREE.ShaderMaterial({
    vertexShader: vs,
    fragmentShader: fragment(shape, additive, lit),
    uniforms: { ...shared, u_p: { value: buf } },
    transparent: shape !== 'debris',
    depthWrite: shape === 'debris',
    depthTest: true,
    side: shape === 'debris' ? THREE.DoubleSide : THREE.FrontSide,
    blending: shape === 'debris' ? THREE.NoBlending : THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: additive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: additive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = shape === 'debris' ? 1 : shape === 'smoke' ? 25 : 30;
  return { mesh, mat, prog, buf, renderId: prog.render.id, count };
}

export function updateParticles(p: ParticleInst, nodes: Map<string, GraphNode>) {
  p.prog.table.fill(p.buf, nodes);
  void getDef;
}
