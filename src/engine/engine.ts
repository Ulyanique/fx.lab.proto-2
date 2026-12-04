import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import type { CameraState, FxGraph, GraphNode, ParamValue } from './types';
import { compileParticles, compileVolume, hexToLinear, indexGraph } from './compile';
import { defaultParams, getDef } from './nodes';
import { emptyGraph, structureSig } from './graphUtil';
import { buildVolume, updateVolume, type Shared, type VolumeInst } from './volume';
import { buildParticles, updateParticles, type ParticleInst } from './particles';

export interface EngineStatus {
  building: boolean;
  error?: string;
  buildMs?: number;
  volumes: number;
  emitters: number;
  particles: number;
  fps: number;
  width: number;
  height: number;
}

/** Emitted while capturing and once more with the finished blob when the capture stops. */
export interface RecordingState {
  recording: boolean;
  /** wall-clock milliseconds captured so far */
  ms: number;
  /** set only on the final call when the capture stopped */
  blob?: Blob;
}

/** Pick the best supported WebM container/codec for MediaRecorder ('' if the browser gives none). */
export function pickRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return '';
  const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  return candidates.find((c) => MediaRecorder.isTypeSupported(c)) ?? '';
}

type Params = Record<string, ParamValue>;

const GRADE = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uExp: { value: 0 },
    uContrast: { value: 1.05 },
    uSat: { value: 1.05 },
    uVig: { value: 0.4 },
    uGrain: { value: 0.035 },
    uAb: { value: 0.0012 },
    uTone: { value: 0 },
    uTime: { value: 0 },
  },
  vertexShader: /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uExp; uniform float uContrast; uniform float uSat; uniform float uVig; uniform float uGrain; uniform float uAb; uniform float uTime;
uniform int uTone;
varying vec2 vUv;
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 aces(vec3 x) { x *= 0.6; const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14; return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0); }
vec3 hable(vec3 x) { const float A = 0.15, B = 0.50, C = 0.10, D = 0.20, E = 0.02, F = 0.30; return ((x * (A * x + C * B) + D * E) / (x * (A * x + B) + D * F)) - E / F; }
vec3 neutral(vec3 color) {
  const float startCompression = 0.8 - 0.04; const float desaturation = 0.15;
  float x = min(color.r, min(color.g, color.b));
  float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  color -= offset;
  float peak = max(color.r, max(color.g, color.b));
  if (peak < startCompression) return color;
  const float d = 1.0 - startCompression;
  float newPeak = 1.0 - d * d / (peak + d - startCompression);
  color *= newPeak / peak;
  float g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
  return mix(color, newPeak * vec3(1.0), g);
}
vec3 oetf(vec3 c) { c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
void main() {
  vec2 cc = vUv - 0.5;
  float r2 = dot(cc, cc);
  vec3 col;
  if (uAb > 0.0) {
    vec2 o = cc * uAb * (1.0 + r2 * 6.0);
    col = vec3(texture2D(tDiffuse, vUv + o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - o).b);
  } else {
    col = texture2D(tDiffuse, vUv).rgb;
  }
  col = max(col, vec3(0.0)) * exp2(uExp);
  if (uTone == 0) col = aces(col);
  else if (uTone == 1) col = neutral(col);
  else if (uTone == 2) col = hable(col * 2.0) / hable(vec3(11.2));
  else col = clamp(col, 0.0, 1.0);
  col = oetf(col);
  col = (col - 0.5) * uContrast + 0.5;
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, uSat);
  col *= 1.0 - uVig * smoothstep(0.1, 0.75, r2 * 2.2);
  float g = hash12(gl_FragCoord.xy + fract(uTime) * 91.7) - 0.5;
  col += g * uGrain * (1.1 - l);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`,
};

const DOME_VS = /* glsl */ `
varying vec3 vDir;
void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const DOME_FS = /* glsl */ `
varying vec3 vDir;
uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uSunDir; uniform vec3 uSunCol;
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 c = h > 0.0 ? mix(uHor, uTop, pow(h, 0.5)) : uHor * 0.9;
  float s = max(dot(d, uSunDir), 0.0);
  c += uSunCol * (pow(s, 12.0) * 0.06 + pow(s, 220.0) * 1.5);
  gl_FragColor = vec4(c, 1.0);
}`;

function makeGroundTexture(kind: string): THREE.CanvasTexture {
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d')!;
  const img = ctx.createImageData(S, S);
  const cfg: Record<string, { base: number[]; amp: number; speck: number }> = {
    asphalt: { base: [0.2, 0.2, 0.21], amp: 0.8, speck: 0.5 },
    dirt: { base: [0.34, 0.25, 0.17], amp: 1.0, speck: 0.25 },
    concrete: { base: [0.46, 0.45, 0.43], amp: 0.55, speck: 0.3 },
  };
  const c = cfg[kind] ?? cfg.asphalt;
  const hash = (x: number, y: number, n: number) => {
    let h = (Math.imul(x & 0xffff, 374761393) + Math.imul(y & 0xffff, 668265263) + Math.imul(n, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  const vnoise = (x: number, y: number, per: number, seed: number) => {
    const xi = Math.floor(x),
      yi = Math.floor(y);
    const fx = x - xi,
      fy = y - yi;
    const ux = fx * fx * (3 - 2 * fx),
      uy = fy * fy * (3 - 2 * fy);
    const h = (a: number, b: number) => hash(((a % per) + per) % per, ((b % per) + per) % per, seed);
    return (h(xi, yi) * (1 - ux) + h(xi + 1, yi) * ux) * (1 - uy) + (h(xi, yi + 1) * (1 - ux) + h(xi + 1, yi + 1) * ux) * uy;
  };
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let n = 0,
        a = 0.5,
        tot = 0;
      for (let o = 0; o < 6; o++) {
        const per = 4 << o;
        n += a * vnoise((x / S) * per, (y / S) * per, per, o + 3);
        tot += a;
        a *= 0.55;
      }
      n /= tot;
      const sp = Math.pow(hash(x, y, 91), 14) * c.speck;
      const dark = hash(x, y, 7) < 0.015 ? 0.55 : 1;
      const k = (0.55 + (n - 0.5) * 2.2 * c.amp + sp) * dark;
      const i = (y * S + x) * 4;
      for (let ch = 0; ch < 3; ch++) {
        const lin = Math.max(0, c.base[ch] * k);
        img.data[i + ch] = Math.min(255, Math.pow(lin, 1 / 2.2) * 255);
      }
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(70, 70);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const wave = (x: number, s: number) => Math.sin(x + s) * 0.5 + Math.sin(x * 2.3 + s * 1.7) * 0.3 + Math.sin(x * 4.1 + s * 0.3) * 0.2;

export class FxEngine {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(32, 1, 0.1, 800);
  controls: OrbitControls;
  composer: EffectComposer;
  bloom: UnrealBloomPass;
  grade: ShaderPass;
  shared: Shared;
  dome: THREE.Mesh;
  ground: THREE.Mesh;
  groundMat: THREE.MeshStandardMaterial;
  groundTex = new Map<string, THREE.CanvasTexture>();
  hemi = new THREE.HemisphereLight(0x223344, 0x080808, 0.4);
  sun = new THREE.DirectionalLight(0xffd0a0, 0.7);
  pls: THREE.PointLight[] = [];

  graph: FxGraph = emptyGraph();
  nodeMap = new Map<string, GraphNode>();
  byType = new Map<string, Params[]>();
  sig = '';
  group: THREE.Group | null = null;
  vols: VolumeInst[] = [];
  prts: ParticleInst[] = [];

  time = 0;
  playing = true;
  speed = 1;
  quality = 0.7;
  recording = false;
  onStatus?: (s: EngineStatus) => void;
  onPlayState?: () => void;
  onRecording?: (s: RecordingState) => void;

  private raf = 0;
  private last = 0;
  private fpsAcc = 0;
  private fpsN = 0;
  private fps = 60;
  private lastStat = 0;
  private buildVer = 0;
  private rebuildTimer: any = 0;
  private building = false;
  private errorMsg = '';
  private buildMs = 0;
  private shaderErrors: string[] = [];
  private lastShake = new THREE.Vector3();
  private w = 1;
  private h = 1;
  private pr = 1;
  private ro?: ResizeObserver;
  private first = true;
  private recorder: MediaRecorder | null = null;
  private recChunks: Blob[] = [];
  private recStart = 0;
  private recLastEmit = 0;
  private recFixedMs = 0;
  private recPrevSpeed = 1;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.debug.onShaderError = (gl, _program, _vs, fs) => {
      const log = gl.getShaderInfoLog(fs) || gl.getShaderInfoLog(_vs) || 'shader error';
      this.shaderErrors.push(log.split('\n').filter(Boolean).slice(0, 4).join(' | '));
      console.error('[fxlab] shader error', log);
    };

    this.shared = {
      u_time: { value: 0 },
      u_age: { value: 0 },
      u_frame: { value: 0 },
      u_res: { value: new THREE.Vector2(1, 1) },
      u_keyDir: { value: new THREE.Vector3(0.5, 0.5, 0.5).normalize() },
      u_keyCol: { value: new THREE.Vector3(0.5, 0.4, 0.3) },
      u_ambSky: { value: new THREE.Vector3(0.05, 0.06, 0.09) },
      u_ambGnd: { value: new THREE.Vector3(0.02, 0.02, 0.02) },
      u_fireP: { value: new THREE.Vector4(0, 2, 0, 0.02) },
      u_fireC: { value: new THREE.Vector3(0, 0, 0) },
      u_groundY: { value: 0 },
    };

    this.camera.position.set(8.5, 4.4, 13);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.set(0, 2.9, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minDistance = 1.5;
    this.controls.maxDistance = 70;
    this.controls.update();

    // environment
    const domeMat = new THREE.ShaderMaterial({
      vertexShader: DOME_VS,
      fragmentShader: DOME_FS,
      uniforms: {
        uTop: { value: new THREE.Vector3() },
        uHor: { value: new THREE.Vector3() },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uSunCol: { value: new THREE.Vector3() },
      },
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), domeMat);
    this.dome.renderOrder = -1000;
    this.dome.frustumCulled = false;
    this.scene.add(this.dome);

    this.groundMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), this.groundMat);
    this.ground.rotation.x = -Math.PI / 2;
    this.scene.add(this.ground);
    this.scene.add(this.hemi, this.sun);
    for (let i = 0; i < 4; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 0, 2);
      this.pls.push(l);
      this.scene.add(l);
    }

    // post
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.8, 0.8);
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GRADE as any);
    this.composer.addPass(this.grade);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas.parentElement ?? canvas);
    this.resize();
  }

  /* ------------------------------ lifecycle ------------------------------ */
  start() {
    if (this.raf) return;
    this.last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.step(dt, now);
      this.composer.render();
      this.stats(now, dt);
    };
    this.raf = requestAnimationFrame(loop);
  }
  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  resize() {
    const el = this.canvas.parentElement ?? this.canvas;
    const w = Math.max(2, el.clientWidth);
    const h = Math.max(2, el.clientHeight);
    this.w = w;
    this.h = h;
    this.pr = Math.max(0.25, Math.min(window.devicePixelRatio || 1, 2) * this.quality);
    this.renderer.setPixelRatio(this.pr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.pr);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.shared.u_res.value.set(Math.round(w * this.pr), Math.round(h * this.pr));
  }

  setQuality(q: number) {
    this.quality = q;
    this.resize();
  }

  setSpeed(v: number) {
    this.speed = v;
  }

  /* ------------------------------- playback ------------------------------- */
  setPlaying(p: boolean) {
    this.playing = p;
    if (p && !this.graph.loop && this.graph.duration > 0 && this.time >= this.graph.duration - 1e-3) this.time = 0;
    this.onPlayState?.();
  }
  restart() {
    this.time = 0;
    this.playing = true;
    this.onPlayState?.();
  }
  seek(t: number) {
    this.time = Math.max(0, t);
  }

  /* --------------------------------- camera -------------------------------- */
  setCamera(c: CameraState) {
    this.camera.position.set(...c.pos);
    this.controls.target.set(...c.target);
    this.camera.fov = c.fov || 32;
    this.camera.updateProjectionMatrix();
    this.lastShake.set(0, 0, 0);
    this.controls.update();
  }
  getCamera(): CameraState {
    const p = this.camera.position.clone().sub(this.lastShake);
    return {
      pos: [round(p.x), round(p.y), round(p.z)],
      target: [round(this.controls.target.x), round(this.controls.target.y), round(this.controls.target.z)],
      fov: this.camera.fov,
    };
  }
  snapshot(): string {
    this.composer.render();
    return this.canvas.toDataURL('image/png');
  }
  /** advance (optionally) and render a single frame synchronously */
  renderFrame(dt = 0) {
    this.step(dt);
    this.composer.render();
  }

  /* ------------------------------- recording ------------------------------ */
  /**
   * Start capturing the canvas to a WebM blob.
   * @param fixedSeconds when > 0, recording auto-stops after this wall-clock time
   *   (used to capture exactly one loop: the clock is rewound to 0 and speed forced to 1);
   *   when 0, capture runs until stopRecording() is called.
   * @returns false when capture is unsupported or already running
   */
  startRecording(fixedSeconds = 0): boolean {
    if (this.recording || typeof MediaRecorder === 'undefined' || typeof this.canvas.captureStream !== 'function') return false;
    const mime = pickRecorderMime();
    const stream = this.canvas.captureStream(60);
    const px = Math.round(this.w * this.pr) * Math.round(this.h * this.pr);
    const videoBitsPerSecond = Math.min(40_000_000, Math.max(8_000_000, Math.round(px * 60 * 0.12)));
    this.recorder = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond } : { videoBitsPerSecond });
    this.recChunks = [];
    this.recorder.ondataavailable = (e) => {
      if (e.data.size) this.recChunks.push(e.data);
    };
    this.recorder.onstop = () => {
      const blob = new Blob(this.recChunks, { type: mime || 'video/webm' });
      this.recChunks = [];
      this.recorder = null;
      this.recording = false;
      this.speed = this.recPrevSpeed;
      this.onRecording?.({ recording: false, ms: performance.now() - this.recStart, blob });
    };
    // trim ~40ms so the clip ends on the last loop frame instead of catching the wrap-around
    this.recFixedMs = fixedSeconds > 0 ? Math.max(200, fixedSeconds * 1000 - 40) : 0;
    this.recPrevSpeed = this.speed;
    this.speed = 1;
    if (this.recFixedMs) {
      this.time = 0;
      this.playing = true;
      this.onPlayState?.();
    }
    this.recStart = performance.now();
    this.recLastEmit = 0;
    this.recorder.start(250);
    this.recording = true;
    this.onRecording?.({ recording: true, ms: 0 });
    return true;
  }

  stopRecording() {
    if (this.recording && this.recorder && this.recorder.state !== 'inactive') this.recorder.stop();
  }

  /* ---------------------------------- graph --------------------------------- */
  setGraph(g: FxGraph) {
    this.graph = g;
    this.nodeMap = new Map(g.nodes.map((n) => [n.id, n]));
    this.byType = new Map();
    for (const n of g.nodes) {
      const arr = this.byType.get(n.type) ?? [];
      arr.push({ ...defaultParams(n.type), ...n.params });
      this.byType.set(n.type, arr);
    }
    const sig = structureSig(g);
    if (sig !== this.sig) {
      this.sig = sig;
      clearTimeout(this.rebuildTimer);
      const delay = this.first ? 0 : 200;
      this.first = false;
      this.rebuildTimer = setTimeout(() => this.rebuild(), delay);
    }
    this.applyParams();
  }

  private P(type: string): Params {
    return this.byType.get(type)?.[0] ?? defaultParams(type);
  }

  private async rebuild() {
    const ver = ++this.buildVer;
    this.building = true;
    this.errorMsg = '';
    this.shaderErrors = [];
    this.emitStatus(true);
    const t0 = performance.now();
    const gi = indexGraph(this.graph);
    const group = new THREE.Group();
    const vols: VolumeInst[] = [];
    const prts: ParticleInst[] = [];
    try {
      for (const n of this.graph.nodes) {
        const d = getDef(n.type);
        if (!d?.sink || n.params.visible === false) continue;
        if (d.sink === 'volume') {
          const v = buildVolume(compileVolume(gi, n), this.shared);
          vols.push(v);
          group.add(v.mesh);
        } else if (d.sink === 'render') {
          const pg = compileParticles(gi, n);
          if (pg) {
            const p = buildParticles(pg, this.shared);
            prts.push(p);
            group.add(p.mesh);
          }
        }
      }
    } catch (e: any) {
      this.errorMsg = String(e?.message ?? e);
      this.building = false;
      this.emitStatus(true);
      return;
    }
    for (const v of vols) updateVolume(v, this.nodeMap);
    for (const p of prts) updateParticles(p, this.nodeMap);
    try {
      await this.renderer.compileAsync(group, this.camera, this.scene);
    } catch (e) {
      console.warn('[fxlab] compileAsync failed', e);
    }
    if (ver !== this.buildVer) {
      this.disposeGroup(group);
      return;
    }
    const old = this.group;
    if (old) {
      this.scene.remove(old);
      this.disposeGroup(old);
    }
    this.scene.add(group);
    this.group = group;
    this.vols = vols;
    this.prts = prts;
    this.building = false;
    this.buildMs = performance.now() - t0;
    if (this.shaderErrors.length) this.errorMsg = this.shaderErrors[0];
    this.applyParams();
    this.emitStatus(true);
  }

  private disposeGroup(g: THREE.Group) {
    g.traverse((o: any) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
  }

  private applyParams() {
    for (const v of this.vols) updateVolume(v, this.nodeMap);
    for (const p of this.prts) updateParticles(p, this.nodeMap);
    this.applyEnv();
    this.applyPost();
  }

  private col(hex: ParamValue): THREE.Vector3 {
    const c = hexToLinear(String(hex));
    return new THREE.Vector3(c[0], c[1], c[2]);
  }

  private applyEnv() {
    const e = this.P('env');
    const top = this.col(e.skyTop);
    const hor = this.col(e.horizon);
    const az = (Number(e.sunAzimuth) * Math.PI) / 180;
    const el = (Number(e.sunElevation) * Math.PI) / 180;
    const dir = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).normalize();
    const sunCol = this.col(e.sunColor);
    const sunI = Number(e.sunIntensity);
    const amb = Number(e.ambient);
    const du = (this.dome.material as THREE.ShaderMaterial).uniforms;
    du.uTop.value.copy(top);
    du.uHor.value.copy(hor);
    du.uSunDir.value.copy(dir);
    du.uSunCol.value.copy(sunCol).multiplyScalar(Math.min(sunI, 1.5));
    this.sun.color.setRGB(sunCol.x, sunCol.y, sunCol.z, THREE.LinearSRGBColorSpace);
    this.sun.intensity = sunI * Math.max(0, Math.sin(el) * 0.7 + 0.3);
    this.sun.position.copy(dir).multiplyScalar(100);
    const skyAmb = hor
      .clone()
      .multiplyScalar(0.7)
      .add(top.clone().multiplyScalar(0.3))
      .multiplyScalar(amb * 1.6);
    this.hemi.color.setRGB(skyAmb.x, skyAmb.y, skyAmb.z, THREE.LinearSRGBColorSpace);
    this.hemi.groundColor.setRGB(skyAmb.x * 0.25, skyAmb.y * 0.25, skyAmb.z * 0.25, THREE.LinearSRGBColorSpace);
    this.hemi.intensity = 1;
    this.shared.u_keyDir.value.copy(dir);
    this.shared.u_keyCol.value.copy(sunCol).multiplyScalar(sunI);
    this.shared.u_ambSky.value.copy(skyAmb);
    this.shared.u_ambGnd.value.copy(skyAmb).multiplyScalar(0.3);
    const fogCol = hor.clone().multiplyScalar(0.9);
    const fogD = Number(e.fog);
    if (!this.scene.fog) this.scene.fog = new THREE.FogExp2(0x000000, 0.01);
    (this.scene.fog as THREE.FogExp2).color.setRGB(fogCol.x, fogCol.y, fogCol.z, THREE.LinearSRGBColorSpace);
    (this.scene.fog as THREE.FogExp2).density = fogD;
    const g = String(e.ground);
    this.ground.visible = g !== 'none';
    this.shared.u_groundY.value = g === 'none' ? -1000 : 0;
    if (g !== 'none') {
      let t = this.groundTex.get(g);
      if (!t) {
        t = makeGroundTexture(g);
        t.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
        this.groundTex.set(g, t);
      }
      if (this.groundMat.map !== t) {
        this.groundMat.map = t;
        this.groundMat.bumpMap = t;
        this.groundMat.bumpScale = 0.8;
        this.groundMat.needsUpdate = true;
      }
    }
  }

  private applyPost() {
    const p = this.P('post');
    const u = this.grade.uniforms as any;
    u.uExp.value = Number(p.exposure);
    u.uContrast.value = Number(p.contrast);
    u.uSat.value = Number(p.saturation);
    u.uVig.value = Number(p.vignette);
    u.uGrain.value = Number(p.grain);
    u.uAb.value = Number(p.aberration);
    u.uTone.value = Math.max(0, ['aces', 'neutral', 'filmic', 'linear'].indexOf(String(p.tonemap)));
    this.bloom.strength = Number(p.bloom);
    this.bloom.radius = Number(p.bloomRadius);
    this.bloom.threshold = Number(p.bloomThreshold);
    const fov = Number(p.fov);
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  /* ------------------------------- per frame ------------------------------- */
  private step(dt: number, now = performance.now()) {
    const D = this.graph.duration;
    if (this.playing) {
      this.time += dt * this.speed;
      if (D > 0 && this.time >= D) {
        if (this.graph.loop) this.time = this.time % D;
        else {
          this.time = D - 1e-4;
          this.playing = false;
          this.onPlayState?.();
        }
      }
    }
    const t = this.time;
    const s = this.shared;
    s.u_time.value = t;
    s.u_age.value = D > 0 ? Math.min(1, t / D) : 0;
    s.u_frame.value = (s.u_frame.value + 1) % 4096;
    (this.grade.uniforms as any).uTime.value = performance.now() / 1000;

    if (this.recording) {
      const ms = now - this.recStart;
      if (this.recFixedMs && ms >= this.recFixedMs) {
        this.stopRecording();
      } else if (now - this.recLastEmit > 200) {
        this.recLastEmit = now;
        this.onRecording?.({ recording: true, ms });
      }
    }

    this.camera.position.sub(this.lastShake);
    this.controls.update();
    this.updateLights(t);
    this.updateShake(t);
    this.dome.position.copy(this.camera.position);
  }

  private updateLights(t: number) {
    const lights = (this.byType.get('light') ?? []).map((p) => {
      const delay = Number(p.delay),
        attack = Math.max(Number(p.attack), 1e-4),
        sustain = Number(p.sustain),
        decay = Math.max(Number(p.decay), 1e-3);
      const x = t - delay;
      let k = 0;
      if (x >= 0) {
        if (x < attack) {
          const a = x / attack;
          k = a * a * (3 - 2 * a);
        } else if (x < attack + sustain) k = 1;
        else k = Math.exp(-(x - attack - sustain) / decay);
      }
      const fl = 1 - Number(p.flicker) * (0.5 + 0.5 * wave(t * Number(p.flickerSpeed), 2.1));
      const pos = p.position as number[];
      const rise = Number(p.rise) * Math.min(Math.max(x, 0), 3);
      return {
        k: k * fl * Number(p.intensity),
        color: hexToLinear(String(p.color)),
        pos: [pos[0], pos[1] + rise, pos[2]],
        range: Number(p.range),
      };
    });
    lights.sort((a, b) => b.k - a.k);
    for (let i = 0; i < this.pls.length; i++) {
      const L = lights[i];
      const pl = this.pls[i];
      if (L && L.k > 0.01) {
        pl.intensity = L.k;
        pl.color.setRGB(L.color[0], L.color[1], L.color[2], THREE.LinearSRGBColorSpace);
        pl.position.set(L.pos[0], L.pos[1], L.pos[2]);
      } else pl.intensity = 0;
    }
    const L0 = lights[0];
    if (L0 && L0.k > 0.01) {
      this.shared.u_fireP.value.set(L0.pos[0], L0.pos[1], L0.pos[2], 1 / Math.max(L0.range * L0.range, 0.01));
      this.shared.u_fireC.value.set(L0.color[0], L0.color[1], L0.color[2]).multiplyScalar(L0.k * 0.0025);
    } else this.shared.u_fireC.value.set(0, 0, 0);
  }

  private updateShake(t: number) {
    this.lastShake.set(0, 0, 0);
    for (const p of this.byType.get('shake') ?? []) {
      const x = t - Number(p.delay);
      if (x < 0) continue;
      const env = Math.exp(-x / Math.max(Number(p.decay), 1e-3)) * Math.min(1, x * 60);
      const f = Number(p.frequency) * Math.PI * 2;
      const a = Number(p.amplitude) * env;
      this.lastShake.x += a * wave(x * f, 1.3);
      this.lastShake.y += a * wave(x * f, 7.1);
      this.lastShake.z += a * 0.5 * wave(x * f, 3.7);
    }
    this.camera.position.add(this.lastShake);
  }

  private stats(now: number, dt: number) {
    this.fpsAcc += dt;
    this.fpsN++;
    if (now - this.lastStat > 500) {
      this.fps = this.fpsN / Math.max(this.fpsAcc, 1e-3);
      this.fpsAcc = 0;
      this.fpsN = 0;
      this.lastStat = now;
      this.emitStatus(false);
    }
  }

  private emitStatus(_force: boolean) {
    this.onStatus?.({
      building: this.building,
      error: this.errorMsg || undefined,
      buildMs: this.buildMs,
      volumes: this.vols.length,
      emitters: this.prts.length,
      particles: this.prts.reduce((a, p) => a + p.count, 0),
      fps: this.fps,
      width: Math.round(this.w * this.pr),
      height: Math.round(this.h * this.pr),
    });
  }

  dispose() {
    this.stop();
    this.stopRecording();
    this.ro?.disconnect();
    if (this.group) {
      this.scene.remove(this.group);
      this.disposeGroup(this.group);
      this.group = null;
    }
    this.vols = [];
    this.prts = [];
    this.composer.dispose();
    this.controls.dispose();
    this.renderer.dispose();
  }
}

function round(n: number) {
  return Math.round(n * 1000) / 1000;
}

const engines = new WeakMap<HTMLCanvasElement, FxEngine>();
export function getEngine(canvas: HTMLCanvasElement): FxEngine {
  let e = engines.get(canvas);
  if (!e) {
    e = new FxEngine(canvas);
    engines.set(canvas, e);
  }
  return e;
}
