import * as THREE from 'three';
import { GLSL_LIB } from './glslLib';
import type { VolumeProgram } from './compile';
import type { GraphNode } from './types';
import { getDef } from './nodes';

export interface Shared {
  u_time: { value: number };
  u_age: { value: number };
  u_frame: { value: number };
  u_res: { value: THREE.Vector2 };
  u_keyDir: { value: THREE.Vector3 };
  u_keyCol: { value: THREE.Vector3 };
  u_ambSky: { value: THREE.Vector3 };
  u_ambGnd: { value: THREE.Vector3 };
  u_fireP: { value: THREE.Vector4 };
  u_fireC: { value: THREE.Vector3 };
  u_groundY: { value: number };
}

export interface VolumeInst {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  prog: VolumeProgram;
  buf: Float32Array;
  nodeId: string;
}

const VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

function fragment(prog: VolumeProgram, steps: number, lsteps: number): string {
  return /* glsl */ `
varying vec3 vWorld;
uniform vec4 u_p[${prog.table.vec4Count}];
uniform float u_time;
uniform float u_age;
uniform float u_frame;
uniform vec3 u_boxMin;
uniform vec3 u_boxMax;
uniform float u_ext;
uniform float u_emit;
uniform float u_g;
uniform float u_shadow;
uniform float u_amb;
uniform float u_fireK;
uniform vec2 u_temp;
uniform vec3 u_keyDir;
uniform vec3 u_keyCol;
uniform vec3 u_ambSky;
uniform vec3 u_ambGnd;
uniform vec4 u_fireP;
uniform vec3 u_fireC;
uniform float u_groundY;
#define STEPS ${steps}
#define LSTEPS ${lsteps}
${GLSL_LIB}
${prog.code}

float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

float lightTau(vec3 p) {
  float len = length(u_boxMax - u_boxMin) * 0.35;
  float s = len * 0.07;
  float d = 0.0;
  float tau = 0.0;
  for (int j = 0; j < LSTEPS; j++) {
    d += s * 0.5;
    vec3 q = p + u_keyDir * d;
    d += s * 0.5;
    if (any(lessThan(q, u_boxMin)) || any(greaterThan(q, u_boxMax))) break;
    tau += fieldDensLod(q) * u_ext * s;
    s *= 1.9;
  }
  return tau * u_shadow;
}

void main() {
  vec3 ro = cameraPosition;
  vec3 rd = normalize(vWorld - ro);
  vec3 rs = vec3(abs(rd.x) < 1e-5 ? 1e-5 : rd.x, abs(rd.y) < 1e-5 ? 1e-5 : rd.y, abs(rd.z) < 1e-5 ? 1e-5 : rd.z);
  vec3 inv = 1.0 / rs;
  vec3 t0 = (u_boxMin - ro) * inv;
  vec3 t1 = (u_boxMax - ro) * inv;
  vec3 tmn = min(t0, t1);
  vec3 tmx = max(t0, t1);
  float tn = max(max(tmn.x, tmn.y), max(tmn.z, 0.0));
  float tf = min(min(tmx.x, tmx.y), tmx.z);
  if (rd.y < 0.0) tf = min(tf, (u_groundY - ro.y) / rd.y);
  if (tf <= tn) discard;

  float dt = (tf - tn) / float(STEPS);
  float t = tn + dt * ign(gl_FragCoord.xy + u_frame * vec2(17.0, 31.0));
  vec3 col = vec3(0.0);
  float T = 1.0;

  for (int i = 0; i < STEPS; i++) {
    vec3 p = ro + rd * t;
    float dens; float heat; vec3 emis; vec3 alb;
    fieldAll(p, dens, heat, emis, alb);
    dens = max(dens, 0.0) * u_ext;
    heat = max(heat, 0.0);
    float emL = max(max(emis.r, emis.g), emis.b);
    if (dens > 0.002 || heat > 0.004 || emL > 0.002) {
      float stepT = exp(-dens * dt);
      vec3 Le = max(emis, vec3(0.0));
      if (heat > 0.004) {
        float K = mix(u_temp.x, u_temp.y, clamp(heat, 0.0, 1.0));
        Le += blackbody(K) * pow(K / max(u_temp.y, 1.0), 2.5) * u_emit * sstep(heat, 0.0, 0.05);
      }
      vec3 Ls = vec3(0.0);
      if (dens > 0.002) {
        float tau = lightTau(p);
        float cs = dot(rd, u_keyDir);
        float ms = 0.0;
        float a = 1.0, b = 1.0, c = 1.0;
        for (int k = 0; k < 3; k++) {
          ms += b * hgPhase(cs, u_g * c) * exp(-tau * a);
          a *= 0.5; b *= 0.5; c *= 0.5;
        }
        ms *= 4.0 * PI;
        float hF = clamp((p.y - u_boxMin.y) / max(u_boxMax.y - u_boxMin.y, 1e-3), 0.0, 1.0);
        vec3 amb = mix(u_ambGnd, u_ambSky, hF) * u_amb;
        vec3 toF = u_fireP.xyz - p;
        float d2 = dot(toF, toF);
        float fph = 0.6 + 0.4 * pow(max(dot(rd, normalize(toF + vec3(1e-4))), 0.0), 2.0);
        float occF = 1.0;
        if (u_fireK > 0.0 && (u_fireC.r + u_fireC.g + u_fireC.b) > 0.01) {
          occF = exp(-fieldDensLod(p + toF * 0.5) * u_ext * sqrt(d2) * 0.3);
        }
        vec3 fireL = u_fireC * u_fireK * fph * occF / (1.0 + d2 * u_fireP.w);
        Ls = alb * (u_keyCol * ms + amb + fireL);
      }
      float k = dens > 1e-4 ? (1.0 - stepT) / dens : dt;
      col += T * (Ls * dens + Le) * k;
      T *= stepT;
      if (T < 0.01) break;
      t += dt;
    } else {
      t += dt * 1.5;
    }
  }
  gl_FragColor = vec4(col, 1.0 - T);
}
`;
}

export function buildVolume(prog: VolumeProgram, shared: Shared): VolumeInst {
  const p = prog.node.params;
  const steps = Math.max(16, Math.min(200, Math.round(Number(p.steps ?? 72))));
  const lsteps = Math.max(0, Math.min(10, Math.round(Number(p.lightSteps ?? 4))));
  const buf = prog.table.makeBuffer();
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: fragment(prog, steps, lsteps),
    uniforms: {
      ...shared,
      u_p: { value: buf },
      u_boxMin: { value: new THREE.Vector3() },
      u_boxMax: { value: new THREE.Vector3() },
      u_ext: { value: 4 },
      u_emit: { value: 8 },
      u_g: { value: 0.35 },
      u_shadow: { value: 1 },
      u_amb: { value: 1 },
      u_fireK: { value: 1 },
      u_temp: { value: new THREE.Vector2(900, 3600) },
    },
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: THREE.BackSide,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 20;
  return { mesh, mat, prog, buf, nodeId: prog.node.id };
}

export function updateVolume(v: VolumeInst, nodes: Map<string, GraphNode>) {
  const node = nodes.get(v.nodeId);
  if (!node) return;
  const def = getDef('volume')!;
  const g = (id: string): any => node.params[id] ?? def.params.find((x) => x.id === id)?.def;
  v.prog.table.fill(v.buf, nodes);
  const c = g('center') as number[];
  const s = g('size') as number[];
  v.mesh.position.set(c[0], c[1], c[2]);
  v.mesh.scale.set(Math.max(s[0], 0.1), Math.max(s[1], 0.1), Math.max(s[2], 0.1));
  const u = v.mat.uniforms;
  u.u_boxMin.value.set(c[0] - s[0] / 2, c[1] - s[1] / 2, c[2] - s[2] / 2);
  u.u_boxMax.value.set(c[0] + s[0] / 2, c[1] + s[1] / 2, c[2] + s[2] / 2);
  u.u_ext.value = Number(g('extinction'));
  u.u_emit.value = Number(g('emissive'));
  u.u_g.value = Number(g('anisotropy'));
  u.u_shadow.value = Number(g('shadow'));
  u.u_amb.value = Number(g('ambient'));
  u.u_fireK.value = Number(g('fireLight'));
  u.u_temp.value.set(Number(g('tempMin')), Number(g('tempMax')));
}
