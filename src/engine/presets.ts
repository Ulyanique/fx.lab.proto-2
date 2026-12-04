import type { CameraState, FxGraph, GraphEdge, GraphNode, ParamValue, RampStop } from './types';
import { defaultParams } from './nodes';
import { autoLayout, newNodeId, normalizeGraph } from './graphUtil';

class B {
  nodes: GraphNode[] = [];
  edges: GraphEdge[] = [];
  n(type: string, params: Record<string, ParamValue> = {}, id?: string): string {
    const nid =
      id ??
      newNodeId(
        this.nodes.map((n) => n.id),
        type,
      );
    this.nodes.push({ id: nid, type, x: 0, y: 0, params: { ...defaultParams(type), ...params } });
    return nid;
  }
  l(from: string, port: string, to: string, tport: string) {
    this.edges.push({ from: `${from}.${port}`, to: `${to}.${tport}` });
  }
  chain(ids: string[]) {
    for (let i = 0; i < ids.length - 1; i++) this.l(ids[i], 'out', ids[i + 1], 'in');
  }
  build(name: string, duration: number, loop: boolean, camera: CameraState): FxGraph {
    const g = normalizeGraph({ name, duration, loop, camera, nodes: this.nodes, edges: this.edges });
    return autoLayout(g);
  }
}

const ramp = (...s: [number, string][]): RampStop[] => s;

/* ----------------------------------------------------------------------- */
function explosion(): FxGraph {
  const b = new B();
  const fb = b.n('fireball', {
    center: [0, 1, 0],
    radius: 3,
    grow: 1.5,
    rise: 3.2,
    turbulence: 1,
    detail: 1.7,
    burn: 1.5,
    soot: 0.9,
    seed: 3,
  });
  const vol = b.n('volume', {
    center: [0, 5, 0],
    size: [15, 13, 15],
    extinction: 3.2,
    emissive: 13,
    tempMin: 1100,
    tempMax: 3700,
    anisotropy: 0.4,
    shadow: 1,
    ambient: 1,
    fireLight: 1.2,
    steps: 72,
    lightSteps: 4,
    albedo: '#4a443d',
  });
  b.l(fb, 'dens', vol, 'density');
  b.l(fb, 'heat', vol, 'heat');

  const sh = b.n('shockwave', { center: [0, 0.25, 0], radius: 7.5, thickness: 0.8, mode: 'ground', speed: 2.2, height: 0.7, seed: 5 });
  const v2 = b.n('volume', {
    center: [0, 1.4, 0],
    size: [18, 3.4, 18],
    extinction: 1.6,
    emissive: 0,
    anisotropy: 0.3,
    steps: 56,
    lightSteps: 3,
    albedo: '#8c7f6c',
    fireLight: 1.4,
  });
  b.l(sh, 'dens', v2, 'density');

  // sparks
  const e1 = b.n('emitter', {
    count: 1900,
    mode: 'burst',
    window: 0.35,
    life: 2.6,
    lifeVar: 0.6,
    shape: 'sphere',
    position: [0, 1, 0],
    size: 0.5,
    direction: [0, 1, 0],
    cone: 180,
    speed: 24,
    speedVar: 0.75,
    seed: 1,
    steps: 22,
  });
  const g1 = b.n('gravity', { g: [0, -9.8, 0], massVar: 0.25 });
  const d1 = b.n('drag', { amount: 0.55, variation: 0.4 });
  const t1 = b.n('turbulence', { amplitude: 9, scale: 0.5, octaves: 2, evolve: 0.7, ramp: 0.25 });
  const gr1 = b.n('ground', { height: 0, bounce: 0.38, friction: 0.5 });
  const r1 = b.n('render', {
    shape: 'spark',
    size: 0.03,
    sizeVar: 0.5,
    stretch: 0.05,
    intensity: 6,
    fadeIn: 0.01,
    fadeOut: 0.5,
    colors: ramp([0, '#fff6e2'], [0.2, '#ffc062'], [0.6, '#ff5a16'], [1, '#3a0a00']),
  });
  b.chain([e1, g1, d1, t1, gr1, r1]);

  // embers
  const e2 = b.n('emitter', {
    count: 700,
    mode: 'burst',
    window: 0.5,
    life: 6,
    lifeVar: 0.5,
    shape: 'sphere',
    position: [0, 1.4, 0],
    size: 1.4,
    cone: 180,
    speed: 7,
    speedVar: 0.8,
    seed: 2,
    steps: 24,
  });
  const g2 = b.n('gravity', { g: [0, 0.8, 0], massVar: 0.4 });
  const d2 = b.n('drag', { amount: 1.1, variation: 0.4 });
  const t2 = b.n('turbulence', { amplitude: 5, scale: 0.3, octaves: 2, evolve: 0.5, ramp: 0.6 });
  const w2 = b.n('wind', { velocity: [1.2, 0.4, 0.3], strength: 0.4, gust: 1.2, gustScale: 0.25 });
  const r2 = b.n('render', {
    shape: 'point',
    size: 0.07,
    sizeVar: 0.6,
    intensity: 3,
    fadeIn: 0.02,
    fadeOut: 0.5,
    flicker: 0.7,
    colors: ramp([0, '#ffd08a'], [0.4, '#ff7a22'], [1, '#4a0c00']),
  });
  b.chain([e2, g2, d2, t2, w2, r2]);

  // debris chunks
  const e3 = b.n('emitter', {
    count: 110,
    mode: 'burst',
    window: 0.08,
    life: 3.8,
    lifeVar: 0.3,
    shape: 'sphere',
    position: [0, 0.8, 0],
    size: 0.7,
    direction: [0, 1, 0],
    cone: 80,
    speed: 14,
    speedVar: 0.7,
    seed: 4,
    steps: 28,
  });
  const g3 = b.n('gravity', { g: [0, -9.8, 0], massVar: 0.1 });
  const d3 = b.n('drag', { amount: 0.18, variation: 0.3 });
  const gr3 = b.n('ground', { height: 0.05, bounce: 0.32, friction: 0.75 });
  const r3 = b.n('render', {
    shape: 'debris',
    size: 0.26,
    sizeVar: 0.7,
    spin: 3,
    intensity: 3.5,
    fadeIn: 0,
    fadeOut: 0.15,
    albedo: '#2d2722',
    lit: 1,
    colors: ramp([0, '#ff9a50'], [0.12, '#a52b08'], [0.3, '#000000'], [1, '#000000']),
  });
  b.chain([e3, g3, d3, gr3, r3]);

  // dust sprites
  const e4 = b.n('emitter', {
    count: 80,
    mode: 'burst',
    window: 0.25,
    life: 5,
    lifeVar: 0.4,
    shape: 'disc',
    position: [0, 0.4, 0],
    size: 2.2,
    height: 0.3,
    direction: [0, 0.2, 0],
    cone: 50,
    speed: 7,
    speedVar: 0.5,
    radial: 1,
    seed: 6,
    steps: 20,
  });
  const g4 = b.n('gravity', { g: [0, 0.7, 0], massVar: 0.3 });
  const d4 = b.n('drag', { amount: 1.5, variation: 0.3 });
  const t4 = b.n('turbulence', { amplitude: 2.4, scale: 0.25, octaves: 1, evolve: 0.3, ramp: 0.5 });
  const r4 = b.n('render', {
    shape: 'smoke',
    blend: 'alpha',
    size: 2.8,
    sizeVar: 0.5,
    grow: 2.4,
    intensity: 1,
    opacity: 0.5,
    fadeIn: 0.08,
    fadeOut: 0.6,
    lit: 1,
    spin: 0.4,
    colors: ramp([0, '#8a7a66'], [1, '#4d4640']),
  });
  b.chain([e4, g4, d4, t4, r4]);

  b.n(
    'light',
    {
      color: '#fff2dc',
      intensity: 500,
      position: [0, 2, 0],
      range: 9,
      delay: 0,
      attack: 0.01,
      sustain: 0.04,
      decay: 0.17,
      flicker: 0,
      rise: 0,
    },
    'flash',
  );
  b.n(
    'light',
    {
      color: '#ff9a50',
      intensity: 300,
      position: [0, 2.4, 0],
      range: 8,
      delay: 0,
      attack: 0.03,
      sustain: 0.15,
      decay: 1.3,
      flicker: 0.25,
      flickerSpeed: 9,
      rise: 1.1,
    },
    'glow',
  );
  b.n('shake', { amplitude: 0.35, frequency: 13, decay: 0.55, delay: 0 });
  b.n('env', {
    skyTop: '#080c18',
    horizon: '#34425e',
    ground: 'asphalt',
    sunAzimuth: 140,
    sunElevation: 14,
    sunColor: '#ffb27a',
    sunIntensity: 1.6,
    ambient: 0.9,
    fog: 0.008,
  });
  b.n('post', {
    exposure: 0.15,
    bloom: 0.65,
    bloomRadius: 0.85,
    bloomThreshold: 0.9,
    tonemap: 'aces',
    contrast: 1.07,
    saturation: 1.08,
    vignette: 0.45,
    grain: 0.04,
    aberration: 0.0007,
    fov: 32,
  });
  return b.build('Fireball Explosion', 7, true, { pos: [7.5, 3.8, 13.5], target: [0, 3.6, 0], fov: 32 });
}

/* ----------------------------------------------------------------------- */
function campfire(): FxGraph {
  const b = new B();
  const fl = b.n('flame', { base: [0, 0.2, 0], height: 2.5, radius: 0.55, turbulence: 1, speed: 1.8, detail: 1.35, seed: 2 });
  const vol = b.n('volume', {
    center: [0, 2.2, 0],
    size: [5, 6, 5],
    extinction: 3,
    emissive: 4.5,
    tempMin: 900,
    tempMax: 3000,
    anisotropy: 0.3,
    steps: 72,
    lightSteps: 2,
    albedo: '#3b3834',
    fireLight: 1,
  });
  b.l(fl, 'heat', vol, 'heat');
  b.l(fl, 'dens', vol, 'density');
  // blue base via colour ramp
  const rp = b.n('ramp', { stops: ramp([0, '#000000'], [0.6, '#0a1a66'], [1, '#3a78ff']) });
  const sc = b.n('vmath', { op: 'scale', b: [3.5, 3.5, 3.5] });
  b.l(fl, 'core', rp, 'x');
  b.l(rp, 'c', sc, 'a');
  b.l(sc, 'v', vol, 'emission');

  const pl = b.n('plume', {
    base: [0, 2.7, 0],
    radius: 0.45,
    spread: 0.28,
    rise: 1.6,
    turbulence: 1,
    detail: 1,
    wind: [0.5, 0, 0.15],
    seed: 4,
  });
  const v2 = b.n('volume', {
    center: [0, 7, 0],
    size: [9, 10, 9],
    extinction: 2.2,
    emissive: 0,
    anisotropy: 0.35,
    steps: 56,
    lightSteps: 3,
    albedo: '#5a5650',
    fireLight: 1.6,
  });
  b.l(pl, 'dens', v2, 'density');

  const e1 = b.n('emitter', {
    count: 450,
    mode: 'continuous',
    window: 0,
    life: 4,
    lifeVar: 0.6,
    shape: 'disc',
    position: [0, 0.5, 0],
    size: 0.35,
    height: 0.2,
    direction: [0, 1, 0],
    cone: 30,
    speed: 2.6,
    speedVar: 0.6,
    seed: 5,
    steps: 22,
  });
  const g1 = b.n('gravity', { g: [0, 0.9, 0], massVar: 0.5 });
  const d1 = b.n('drag', { amount: 0.6, variation: 0.4 });
  const t1 = b.n('turbulence', { amplitude: 4, scale: 0.4, octaves: 2, evolve: 0.5, ramp: 0.5 });
  const w1 = b.n('wind', { velocity: [0.8, 0.3, 0.2], strength: 0.3, gust: 0.9, gustScale: 0.3 });
  const r1 = b.n('render', {
    shape: 'point',
    size: 0.045,
    sizeVar: 0.6,
    intensity: 4,
    fadeIn: 0.03,
    fadeOut: 0.55,
    flicker: 0.8,
    colors: ramp([0, '#ffd890'], [0.4, '#ff7a1c'], [1, '#3a0800']),
  });
  b.chain([e1, g1, d1, t1, w1, r1]);

  const e2 = b.n('emitter', {
    count: 90,
    mode: 'continuous',
    window: 0,
    life: 1.6,
    lifeVar: 0.5,
    shape: 'disc',
    position: [0, 0.6, 0],
    size: 0.25,
    direction: [0, 1, 0],
    cone: 40,
    speed: 5,
    speedVar: 0.6,
    seed: 8,
    steps: 20,
  });
  const g2 = b.n('gravity', { g: [0, -7, 0], massVar: 0.3 });
  const d2 = b.n('drag', { amount: 0.5, variation: 0.3 });
  const gr2 = b.n('ground', { height: 0.05, bounce: 0.3, friction: 0.5 });
  const r2 = b.n('render', {
    shape: 'spark',
    size: 0.018,
    stretch: 0.04,
    intensity: 7,
    fadeOut: 0.5,
    colors: ramp([0, '#fff1c8'], [0.3, '#ffac4a'], [1, '#400a00']),
  });
  b.chain([e2, g2, d2, gr2, r2]);

  const fk = b.n('flicker', { freq: 7, amount: 0.45, seed: 3 });
  void fk;
  b.n('light', {
    color: '#ff8a3a',
    intensity: 45,
    position: [0, 1.3, 0],
    range: 5,
    delay: 0,
    attack: 0.01,
    sustain: 100000,
    decay: 1,
    flicker: 0.4,
    flickerSpeed: 11,
  });
  b.n('env', {
    skyTop: '#03050a',
    horizon: '#121a28',
    ground: 'dirt',
    sunAzimuth: -60,
    sunElevation: 30,
    sunColor: '#9fb4ff',
    sunIntensity: 0.12,
    ambient: 0.35,
    fog: 0.012,
  });
  b.n('post', {
    exposure: 0,
    bloom: 0.35,
    bloomRadius: 0.7,
    bloomThreshold: 1.0,
    tonemap: 'aces',
    contrast: 1.08,
    saturation: 1.05,
    vignette: 0.5,
    grain: 0.045,
    aberration: 0.0012,
    fov: 30,
  });
  const g = b.build('Campfire', 0, false, { pos: [4.6, 2.5, 7.4], target: [0, 1.9, 0], fov: 30 });
  g.loop = true;
  return g;
}

/* ----------------------------------------------------------------------- */
function smokeColumn(): FxGraph {
  const b = new B();
  const pl = b.n('plume', {
    base: [0, 0, 0],
    radius: 1.1,
    spread: 0.42,
    rise: 2.2,
    turbulence: 1.1,
    detail: 0.85,
    wind: [0.9, 0, 0.2],
    seed: 7,
  });
  const vol = b.n('volume', {
    center: [0, 7, 0],
    size: [14, 15, 14],
    extinction: 3.4,
    emissive: 0,
    anisotropy: 0.45,
    shadow: 1.5,
    ambient: 1.1,
    steps: 80,
    lightSteps: 5,
    albedo: '#8e8981',
  });
  b.l(pl, 'dens', vol, 'density');
  b.n('env', {
    skyTop: '#2d4263',
    horizon: '#9db4cf',
    ground: 'concrete',
    sunAzimuth: 70,
    sunElevation: 32,
    sunColor: '#fff0dc',
    sunIntensity: 3.2,
    ambient: 0.9,
    fog: 0.006,
  });
  b.n('post', {
    exposure: -0.2,
    bloom: 0.25,
    bloomRadius: 0.6,
    bloomThreshold: 1.2,
    tonemap: 'neutral',
    contrast: 1.05,
    saturation: 1.0,
    vignette: 0.3,
    grain: 0.03,
    aberration: 0.0008,
    fov: 35,
  });
  return b.build('Smoke Column', 0, false, { pos: [12, 5, 18], target: [0, 5.5, 0], fov: 36 });
}

/* ----------------------------------------------------------------------- */
function dustImpact(): FxGraph {
  const b = new B();
  const fb = b.n('fireball', {
    center: [0, 0.6, 0],
    radius: 2.8,
    grow: 2.4,
    rise: 0.8,
    turbulence: 1.15,
    detail: 1.5,
    burn: 0.08,
    soot: 0.5,
    squash: 0.62,
    seed: 11,
  });
  const vol = b.n('volume', {
    center: [0, 2.5, 0],
    size: [13, 6, 13],
    extinction: 2.6,
    emissive: 0,
    anisotropy: 0.3,
    shadow: 1.2,
    ambient: 1.3,
    steps: 72,
    lightSteps: 4,
    albedo: '#9a8a73',
  });
  b.l(fb, 'dens', vol, 'density');
  const sh = b.n('shockwave', { center: [0, 0.2, 0], radius: 6.2, thickness: 0.7, mode: 'ground', speed: 2.6, height: 0.5, seed: 2 });
  const v2 = b.n('volume', {
    center: [0, 1, 0],
    size: [16, 2.4, 16],
    extinction: 1.8,
    emissive: 0,
    steps: 48,
    lightSteps: 3,
    albedo: '#a0917a',
  });
  b.l(sh, 'dens', v2, 'density');

  const e1 = b.n('emitter', {
    count: 900,
    mode: 'burst',
    window: 0.08,
    life: 2.4,
    lifeVar: 0.5,
    shape: 'disc',
    position: [0, 0.3, 0],
    size: 0.6,
    height: 0.2,
    direction: [0, 1, 0],
    cone: 70,
    speed: 11,
    speedVar: 0.7,
    radial: 0.5,
    seed: 3,
    steps: 22,
  });
  const g1 = b.n('gravity', { g: [0, -9.8, 0], massVar: 0.3 });
  const d1 = b.n('drag', { amount: 0.35, variation: 0.4 });
  const gr1 = b.n('ground', { height: 0.04, bounce: 0.35, friction: 0.7 });
  const r1 = b.n('render', {
    shape: 'debris',
    size: 0.09,
    sizeVar: 0.8,
    spin: 4,
    intensity: 0,
    fadeOut: 0.1,
    albedo: '#5d5246',
    lit: 1,
    colors: ramp([0, '#000000'], [1, '#000000']),
  });
  b.chain([e1, g1, d1, gr1, r1]);

  const e2 = b.n('emitter', {
    count: 120,
    mode: 'burst',
    window: 0.2,
    life: 4.5,
    lifeVar: 0.4,
    shape: 'disc',
    position: [0, 0.35, 0],
    size: 1.6,
    height: 0.2,
    direction: [0, 0.15, 0],
    cone: 50,
    speed: 8,
    speedVar: 0.5,
    radial: 1,
    seed: 9,
    steps: 20,
  });
  const g2 = b.n('gravity', { g: [0, 0.4, 0], massVar: 0.3 });
  const d2 = b.n('drag', { amount: 1.6, variation: 0.3 });
  const t2 = b.n('turbulence', { amplitude: 2.5, scale: 0.3, octaves: 1, evolve: 0.3, ramp: 0.4 });
  const r2 = b.n('render', {
    shape: 'smoke',
    blend: 'alpha',
    size: 2.2,
    sizeVar: 0.5,
    grow: 2.6,
    opacity: 0.4,
    fadeIn: 0.06,
    fadeOut: 0.65,
    lit: 1,
    spin: 0.4,
    colors: ramp([0, '#a8977e'], [1, '#6f655a']),
  });
  b.chain([e2, g2, d2, t2, r2]);

  b.n('shake', { amplitude: 0.22, frequency: 11, decay: 0.4, delay: 0 });
  b.n('env', {
    skyTop: '#3f5f8c',
    horizon: '#c3cfdc',
    ground: 'dirt',
    sunAzimuth: 120,
    sunElevation: 22,
    sunColor: '#ffe2bd',
    sunIntensity: 3.6,
    ambient: 1.0,
    fog: 0.005,
  });
  b.n('post', {
    exposure: -0.1,
    bloom: 0.2,
    bloomRadius: 0.6,
    bloomThreshold: 1.3,
    tonemap: 'neutral',
    contrast: 1.06,
    saturation: 1.0,
    vignette: 0.3,
    grain: 0.035,
    aberration: 0.001,
    fov: 32,
  });
  return b.build('Dust Impact', 5, true, { pos: [9, 3.2, 14], target: [0, 1.6, 0], fov: 34 });
}

/* ----------------------------------------------------------------------- */
function muzzleFlash(): FxGraph {
  const b = new B();
  const t = b.n('time');
  const off = b.n('math', { op: 'subtract', b: 0.25 });
  b.l(t, 't', off, 'a');
  const fb = b.n('fireball', {
    center: [0.4, 1.6, 0],
    radius: 0.9,
    grow: 12,
    rise: 0.4,
    turbulence: 1.2,
    detail: 2.2,
    burn: 0.1,
    soot: 0.3,
    squash: 0.8,
    seed: 21,
  });
  b.l(off, 'v', fb, 'time');
  const vol = b.n('volume', {
    center: [1, 1.8, 0],
    size: [5, 3.5, 4],
    extinction: 3,
    emissive: 14,
    tempMin: 1000,
    tempMax: 4200,
    anisotropy: 0.2,
    steps: 64,
    lightSteps: 2,
    albedo: '#6a6560',
    fireLight: 1,
  });
  b.l(fb, 'dens', vol, 'density');
  b.l(fb, 'heat', vol, 'heat');

  const e1 = b.n('emitter', {
    count: 260,
    mode: 'burst',
    delay: 0.25,
    window: 0.05,
    life: 0.9,
    lifeVar: 0.6,
    shape: 'point',
    position: [0.3, 1.6, 0],
    direction: [1, 0.08, 0],
    cone: 16,
    speed: 38,
    speedVar: 0.6,
    seed: 4,
    steps: 20,
  });
  const g1 = b.n('gravity', { g: [0, -9.8, 0], massVar: 0.2 });
  const d1 = b.n('drag', { amount: 1.2, variation: 0.4 });
  const gr1 = b.n('ground', { height: 0, bounce: 0.4, friction: 0.5 });
  const r1 = b.n('render', {
    shape: 'spark',
    size: 0.022,
    stretch: 0.035,
    intensity: 8,
    fadeOut: 0.5,
    colors: ramp([0, '#ffffff'], [0.25, '#ffcf80'], [0.7, '#ff6a20'], [1, '#2a0600']),
  });
  b.chain([e1, g1, d1, gr1, r1]);

  const e2 = b.n('emitter', {
    count: 24,
    mode: 'burst',
    delay: 0.27,
    window: 0.05,
    life: 2,
    lifeVar: 0.4,
    shape: 'sphere',
    position: [0.4, 1.6, 0],
    size: 0.15,
    direction: [1, 0.15, 0],
    cone: 30,
    speed: 5,
    speedVar: 0.5,
    seed: 9,
    steps: 18,
  });
  const d2 = b.n('drag', { amount: 1.5, variation: 0.3 });
  const g2 = b.n('gravity', { g: [0, 0.5, 0] });
  const r2 = b.n('render', {
    shape: 'smoke',
    blend: 'alpha',
    size: 0.9,
    sizeVar: 0.5,
    grow: 3,
    opacity: 0.35,
    fadeIn: 0.1,
    fadeOut: 0.7,
    lit: 1,
    colors: ramp([0, '#b9b0a4'], [1, '#6d6760']),
  });
  b.chain([e2, g2, d2, r2]);

  b.n('light', {
    color: '#ffd9a0',
    intensity: 50,
    position: [0.8, 1.7, 0],
    range: 6,
    delay: 0.25,
    attack: 0.004,
    sustain: 0.025,
    decay: 0.07,
    flicker: 0,
    rise: 0,
  });
  b.n('shake', { amplitude: 0.12, frequency: 24, decay: 0.12, delay: 0.25 });
  b.n('env', {
    skyTop: '#03050a',
    horizon: '#141b27',
    ground: 'concrete',
    sunAzimuth: -120,
    sunElevation: 25,
    sunColor: '#9fb4ff',
    sunIntensity: 0.2,
    ambient: 0.3,
    fog: 0.012,
  });
  b.n('post', {
    exposure: 0.1,
    bloom: 0.5,
    bloomRadius: 0.6,
    bloomThreshold: 1.0,
    tonemap: 'aces',
    contrast: 1.1,
    saturation: 1.05,
    vignette: 0.5,
    grain: 0.05,
    aberration: 0.0016,
    fov: 28,
  });
  return b.build('Muzzle Flash', 1.8, true, { pos: [3.2, 1.9, 6.2], target: [1, 1.6, 0], fov: 28 });
}

/* ----------------------------------------------------------------------- */
function sparks(): FxGraph {
  const b = new B();
  const e1 = b.n('emitter', {
    count: 800,
    mode: 'continuous',
    window: 0,
    life: 1.4,
    lifeVar: 0.6,
    shape: 'point',
    position: [0, 0.9, 0],
    direction: [0.7, 0.45, 0.1],
    cone: 30,
    speed: 6.5,
    speedVar: 0.7,
    seed: 12,
    steps: 24,
  });
  const g1 = b.n('gravity', { g: [0, -9.8, 0], massVar: 0.3 });
  const d1 = b.n('drag', { amount: 0.35, variation: 0.5 });
  const t1 = b.n('turbulence', { amplitude: 3, scale: 0.9, octaves: 1, evolve: 1, ramp: 0.2 });
  const gr1 = b.n('ground', { height: 0, bounce: 0.45, friction: 0.5 });
  const r1 = b.n('render', {
    shape: 'spark',
    size: 0.01,
    sizeVar: 0.4,
    stretch: 0.03,
    intensity: 4,
    fadeIn: 0,
    fadeOut: 0.4,
    colors: ramp([0, '#ffffff'], [0.2, '#ffd27a'], [0.55, '#ff7a1e'], [1, '#2a0800']),
  });
  b.chain([e1, g1, d1, t1, gr1, r1]);
  const e2 = b.n('emitter', {
    count: 260,
    mode: 'continuous',
    window: 0,
    life: 2.4,
    lifeVar: 0.5,
    shape: 'sphere',
    position: [0, 0.9, 0],
    size: 0.1,
    direction: [0.5, 0.5, 0],
    cone: 80,
    speed: 2.4,
    speedVar: 0.7,
    seed: 4,
    steps: 22,
  });
  const g2 = b.n('gravity', { g: [0, 0.3, 0] });
  const d2 = b.n('drag', { amount: 0.9, variation: 0.3 });
  const t2 = b.n('turbulence', { amplitude: 3, scale: 0.5, octaves: 2, evolve: 0.6, ramp: 0.3 });
  const r2 = b.n('render', {
    shape: 'point',
    size: 0.035,
    intensity: 3,
    fadeOut: 0.6,
    flicker: 0.7,
    colors: ramp([0, '#ffcf80'], [0.5, '#ff6a18'], [1, '#2a0800']),
  });
  b.chain([e2, g2, d2, t2, r2]);
  b.n('light', {
    color: '#ffb060',
    intensity: 12,
    position: [0.3, 1, 0],
    range: 4,
    attack: 0.01,
    sustain: 100000,
    decay: 1,
    flicker: 0.8,
    flickerSpeed: 22,
  });
  b.n('env', {
    skyTop: '#020307',
    horizon: '#0c121c',
    ground: 'concrete',
    sunAzimuth: 30,
    sunElevation: 20,
    sunColor: '#9fb4ff',
    sunIntensity: 0.1,
    ambient: 0.25,
    fog: 0.02,
  });
  b.n('post', {
    exposure: 0.2,
    bloom: 0.45,
    bloomRadius: 0.55,
    bloomThreshold: 1.1,
    tonemap: 'aces',
    contrast: 1.1,
    saturation: 1.05,
    vignette: 0.55,
    grain: 0.05,
    aberration: 0.002,
    fov: 30,
  });
  const g = b.build('Grinder Sparks', 0, false, { pos: [2.8, 1.8, 5.4], target: [1.2, 0.8, 0], fov: 30 });
  g.loop = true;
  return g;
}

/* ----------------------------------------------------------------------- */
function plasma(): FxGraph {
  const b = new B();
  const adv = b.n('advect', { strength: 1.6, scale: 0.85, buoyancy: 0, span: 6, evolve: 0.35, steps: 4 });
  const sp = b.n('sphere', { center: [0, 2.6, 0], radius: 1.15 });
  const nz = b.n('noise', { scale: 2.3, evolve: 0.9, seed: 3, mode: 'ridged', octaves: 4 });
  const rm = b.n('remap', { inMin: 0, inMax: 1, outMin: 0.45, outMax: -0.45, clamp: true });
  const add = b.n('math', { op: 'add' });
  const fo = b.n('falloff', { offset: 0, soft: 0.55 });
  const pos = b.n('position');
  b.l(pos, 'p', adv, 'pos');
  b.l(adv, 'p', sp, 'pos');
  b.l(adv, 'p', nz, 'pos');
  b.l(nz, 'v', rm, 'x');
  b.l(sp, 'd', add, 'a');
  b.l(rm, 'v', add, 'b');
  b.l(add, 'v', fo, 'd');
  const dn = b.n('math', { op: 'multiply', b: 0.35 });
  b.l(fo, 'v', dn, 'a');
  const mx = b.n('math', { op: 'multiply' });
  b.l(fo, 'v', mx, 'a');
  b.l(nz, 'v', mx, 'b');
  const rp = b.n('ramp', { stops: ramp([0, '#000000'], [0.25, '#0a14b0'], [0.55, '#2f6bff'], [0.85, '#7fd8ff'], [1, '#ffffff']) });
  b.l(mx, 'v', rp, 'x');
  const gain = b.n('vmath', { op: 'scale', b: [3.2, 3.2, 3.2] });
  b.l(rp, 'c', gain, 'a');
  const vol = b.n('volume', {
    center: [0, 2.6, 0],
    size: [5.5, 5.5, 5.5],
    extinction: 3,
    emissive: 1,
    anisotropy: 0.1,
    steps: 72,
    lightSteps: 0,
    albedo: '#10131c',
    fireLight: 0,
  });
  b.l(dn, 'v', vol, 'density');
  b.l(gain, 'v', vol, 'emission');

  const e1 = b.n('emitter', {
    count: 1400,
    mode: 'continuous',
    window: 0,
    life: 2.5,
    lifeVar: 0.5,
    shape: 'shell',
    position: [0, 2.6, 0],
    size: 1.9,
    cone: 180,
    speed: 0,
    speedVar: 0,
    seed: 7,
    steps: 28,
  });
  const at = b.n('attractor', { center: [0, 2.6, 0], strength: 26, radius: 3 });
  const vt = b.n('vortex', { center: [0, 2.6, 0], axis: [0.3, 1, 0.1], strength: 12, pull: 0.5, radius: 3 });
  const d1 = b.n('drag', { amount: 0.7, variation: 0.3 });
  const r1 = b.n('render', {
    shape: 'spark',
    size: 0.012,
    stretch: 0.05,
    intensity: 4,
    fadeIn: 0.1,
    fadeOut: 0.4,
    colors: ramp([0, '#7fd8ff'], [0.5, '#3a6bff'], [1, '#10104a']),
  });
  b.chain([e1, at, vt, d1, r1]);

  b.n('light', {
    color: '#4aa0ff',
    intensity: 60,
    position: [0, 2.6, 0],
    range: 6,
    attack: 0.1,
    sustain: 100000,
    decay: 1,
    flicker: 0.25,
    flickerSpeed: 6,
  });
  b.n('env', {
    skyTop: '#020409',
    horizon: '#0a1220',
    ground: 'concrete',
    sunAzimuth: 0,
    sunElevation: 10,
    sunColor: '#6f8fff',
    sunIntensity: 0.06,
    ambient: 0.2,
    fog: 0.015,
  });
  b.n('post', {
    exposure: 0,
    bloom: 0.55,
    bloomRadius: 0.7,
    bloomThreshold: 0.9,
    tonemap: 'aces',
    contrast: 1.08,
    saturation: 1.1,
    vignette: 0.5,
    grain: 0.04,
    aberration: 0.002,
    fov: 32,
  });
  const g = b.build('Plasma Orb', 0, false, { pos: [5.5, 3.2, 9.2], target: [0, 2.6, 0], fov: 32 });
  g.loop = true;
  return g;
}

/* ----------------------------------------------------------------------- */
function starter(): FxGraph {
  const b = new B();
  const pos = b.n('position');
  const wp = b.n('warp', { amount: 0.9, scale: 0.9, evolve: 0.25, octaves: 2 });
  const sp = b.n('sphere', { center: [0, 2.2, 0], radius: 1.4 });
  const nz = b.n('noise', { scale: 1.8, evolve: 0.3, mode: 'billow', octaves: 5 });
  const rm = b.n('remap', { outMin: 0.5, outMax: -0.5 });
  const add = b.n('math', { op: 'add' });
  const fo = b.n('falloff', { soft: 0.7 });
  const vol = b.n('volume', {
    center: [0, 2.5, 0],
    size: [6, 6, 6],
    extinction: 4.5,
    shadow: 1.4,
    albedo: '#cfc9c0',
    steps: 64,
    lightSteps: 5,
  });
  b.l(pos, 'p', wp, 'pos');
  b.l(wp, 'p', sp, 'pos');
  b.l(wp, 'p', nz, 'pos');
  b.l(nz, 'v', rm, 'x');
  b.l(sp, 'd', add, 'a');
  b.l(rm, 'v', add, 'b');
  b.l(add, 'v', fo, 'd');
  b.l(fo, 'v', vol, 'density');
  b.n('env', {
    skyTop: '#2a3c58',
    horizon: '#8ea4c0',
    ground: 'concrete',
    sunAzimuth: 60,
    sunElevation: 35,
    sunColor: '#fff0dc',
    sunIntensity: 2.0,
    ambient: 0.8,
    fog: 0.006,
  });
  b.n('post', { exposure: -0.2, bloom: 0.15, tonemap: 'neutral' });
  return b.build('Starter Cloud', 0, false, { pos: [7, 3.6, 10], target: [0, 2.4, 0], fov: 34 });
}

export interface Preset {
  id: string;
  name: string;
  tag: string;
  build: () => FxGraph;
}

export const PRESETS: Preset[] = [
  { id: 'explosion', name: 'Fireball Explosion', tag: 'pyro · particles', build: explosion },
  { id: 'campfire', name: 'Campfire', tag: 'flame · embers', build: campfire },
  { id: 'smoke', name: 'Smoke Column', tag: 'volume', build: smokeColumn },
  { id: 'dust', name: 'Dust Impact', tag: 'volume · debris', build: dustImpact },
  { id: 'muzzle', name: 'Muzzle Flash', tag: 'flash · sparks', build: muzzleFlash },
  { id: 'sparks', name: 'Grinder Sparks', tag: 'particles', build: sparks },
  { id: 'plasma', name: 'Plasma Orb', tag: 'field graph', build: plasma },
  { id: 'starter', name: 'Starter Cloud', tag: 'minimal graph', build: starter },
];
