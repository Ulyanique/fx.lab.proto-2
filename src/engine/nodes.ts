import type { NodeDef, ParamDef, PortDef, RampStop, Vec3, ParamValue } from './types';

/* ---------- small builders ---------- */
const F = (id: string, def: number, o: Partial<PortDef> = {}): PortDef => ({ id, type: 'float', def, ...o });
const V = (id: string, def: Vec3, o: Partial<PortDef> = {}): PortDef => ({ id, type: 'vec3', def, ...o });
const VC = (id: string, def: string, o: Partial<PortDef> = {}): PortDef => ({ id, type: 'vec3', def, color: true, ...o });
const POS = (): PortDef => ({ id: 'pos', type: 'vec3', auto: 'P' });
const TIME = (): PortDef => ({ id: 'time', type: 'float', auto: 'time' });
const OUT = (id: string, type: 'float' | 'vec3' = 'float', label?: string): PortDef => ({ id, type, label });
const PIN = (): PortDef => ({ id: 'in', type: 'particles', label: '' });
const POUT = (): PortDef => ({ id: 'out', type: 'particles', label: '' });

const pf = (id: string, def: number, min: number, max: number, step = 0.01, label?: string): ParamDef => ({
  id,
  label,
  kind: 'float',
  def,
  min,
  max,
  step,
});
const pi = (id: string, def: number, min: number, max: number, label?: string): ParamDef => ({
  id,
  label,
  kind: 'int',
  def,
  min,
  max,
  step: 1,
});
const pe = (id: string, options: string[], def?: string, label?: string, showIf?: ParamDef['showIf']): ParamDef => ({
  id,
  label,
  kind: 'enum',
  options,
  def: def ?? options[0],
  showIf,
});
const pb = (id: string, def: boolean, label?: string): ParamDef => ({ id, label, kind: 'bool', def });
const pc = (id: string, def: string, label?: string, showIf?: ParamDef['showIf']): ParamDef => ({ id, label, kind: 'color', def, showIf });
const pv = (id: string, def: Vec3, min = -100, max = 100, step = 0.05, label?: string): ParamDef => ({
  id,
  label,
  kind: 'vec3',
  def,
  min,
  max,
  step,
});
const pr = (id: string, def: RampStop[], label?: string): ParamDef => ({ id, label, kind: 'ramp', def });

const L = (n: number): string => {
  const s = String(n);
  return /[.e]/.test(s) ? s : s + '.0';
};

export const CATEGORIES = ['Input', 'Math', 'Noise', 'Shape', 'Space', 'Color', 'Pyro', 'Particles', 'Output'];

const defs: NodeDef[] = [];
const add = (d: NodeDef) => defs.push(d);

/* ================= INPUT ================= */
add({
  type: 'time',
  label: 'Time',
  cat: 'Input',
  desc: 'Effect clock: seconds and normalised age',
  inputs: [],
  outputs: [OUT('t', 'float', 'sec'), OUT('age', 'float', 'age 0-1')],
  params: [],
  emit: (c) => `float ${c.o('t')} = u_time;\nfloat ${c.o('age')} = u_age;`,
});
add({
  type: 'position',
  label: 'Position',
  cat: 'Input',
  desc: 'World space sample position',
  inputs: [],
  outputs: [OUT('p', 'vec3', 'P')],
  params: [],
  emit: (c) => `vec3 ${c.o('p')} = P;`,
});
add({
  type: 'float',
  label: 'Float',
  cat: 'Input',
  inputs: [],
  outputs: [OUT('v')],
  params: [pf('value', 1, -100, 100, 0.01)],
  emit: (c) => `float ${c.o('v')} = ${c.f('value')};`,
});
add({
  type: 'vector',
  label: 'Vector',
  cat: 'Input',
  inputs: [],
  outputs: [OUT('v', 'vec3')],
  params: [pv('value', [0, 1, 0])],
  emit: (c) => `vec3 ${c.o('v')} = ${c.v3('value')};`,
});
add({
  type: 'color',
  label: 'Color',
  cat: 'Input',
  desc: 'Linear colour constant (HDR gain via multiply)',
  inputs: [],
  outputs: [OUT('c', 'vec3')],
  params: [pc('value', '#ff7a1a')],
  emit: (c) => `vec3 ${c.o('c')} = ${c.v3('value')};`,
});
add({
  type: 'split',
  label: 'Split',
  cat: 'Input',
  inputs: [V('v', [0, 0, 0])],
  outputs: [OUT('x'), OUT('y'), OUT('z')],
  params: [],
  emit: (c) =>
    `vec3 ${c.uid}_s = ${c.i('v')};\nfloat ${c.o('x')} = ${c.uid}_s.x;\nfloat ${c.o('y')} = ${c.uid}_s.y;\nfloat ${c.o('z')} = ${c.uid}_s.z;`,
});
add({
  type: 'combine',
  label: 'Combine',
  cat: 'Input',
  inputs: [F('x', 0), F('y', 0), F('z', 0)],
  outputs: [OUT('v', 'vec3')],
  params: [],
  emit: (c) => `vec3 ${c.o('v')} = vec3(${c.i('x')}, ${c.i('y')}, ${c.i('z')});`,
});

/* ================= MATH ================= */
const MATH_OPS = [
  'add',
  'subtract',
  'multiply',
  'divide',
  'power',
  'min',
  'max',
  'modulo',
  'abs',
  'negate',
  'sin',
  'cos',
  'floor',
  'fract',
  'sqrt',
  'exp',
  'log',
  'step',
  'saturate',
];
add({
  type: 'math',
  label: 'Math',
  cat: 'Math',
  inputs: [F('a', 0), F('b', 1)],
  outputs: [OUT('v')],
  params: [pe('op', MATH_OPS, 'multiply')],
  emit: (c) => {
    const a = c.i('a'),
      b = c.i('b');
    const m: Record<string, string> = {
      add: `${a} + ${b}`,
      subtract: `${a} - ${b}`,
      multiply: `${a} * ${b}`,
      divide: `sdiv(${a}, ${b})`,
      power: `pow(abs(${a}), ${b})`,
      min: `min(${a}, ${b})`,
      max: `max(${a}, ${b})`,
      modulo: `mod(${a}, max(abs(${b}), 1e-5))`,
      abs: `abs(${a})`,
      negate: `-(${a})`,
      sin: `sin(${a})`,
      cos: `cos(${a})`,
      floor: `floor(${a})`,
      fract: `fract(${a})`,
      sqrt: `sqrt(max(${a}, 0.0))`,
      exp: `exp(${a})`,
      log: `log(max(${a}, 1e-6))`,
      step: `step(${b}, ${a})`,
      saturate: `clamp(${a}, 0.0, 1.0)`,
    };
    return `float ${c.o('v')} = ${m[c.s('op')] ?? a};`;
  },
});
const VOPS = ['add', 'subtract', 'multiply', 'divide', 'scale', 'cross', 'normalize', 'dot', 'length', 'distance'];
add({
  type: 'vmath',
  label: 'Vector Math',
  cat: 'Math',
  inputs: [V('a', [0, 0, 0]), V('b', [1, 1, 1])],
  outputs: [OUT('v', 'vec3'), OUT('s', 'float', 'scalar')],
  params: [pe('op', VOPS, 'add')],
  emit: (c) => {
    const a = c.i('a'),
      b = c.i('b'),
      op = c.s<string>('op');
    const sc: Record<string, string> = { dot: `dot(${a}, ${b})`, length: `length(${a})`, distance: `distance(${a}, ${b})` };
    const ve: Record<string, string> = {
      add: `${a} + ${b}`,
      subtract: `${a} - ${b}`,
      multiply: `${a} * ${b}`,
      divide: `${a} / max(abs(${b}), vec3(1e-5))`,
      scale: `${a} * ${b}.x`,
      cross: `cross(${a}, ${b})`,
      normalize: `normalize(${a} + vec3(1e-6))`,
    };
    if (sc[op]) return `float ${c.o('s')} = ${sc[op]};\nvec3 ${c.o('v')} = vec3(${c.o('s')});`;
    return `vec3 ${c.o('v')} = ${ve[op] ?? a};\nfloat ${c.o('s')} = length(${c.o('v')});`;
  },
});
add({
  type: 'mix',
  label: 'Mix',
  cat: 'Math',
  inputs: [F('a', 0), F('b', 1), F('t', 0.5, { min: 0, max: 1 })],
  outputs: [OUT('v')],
  params: [],
  emit: (c) => `float ${c.o('v')} = mix(${c.i('a')}, ${c.i('b')}, ${c.i('t')});`,
});
add({
  type: 'mixc',
  label: 'Mix Vector',
  cat: 'Math',
  inputs: [V('a', [0, 0, 0]), V('b', [1, 1, 1]), F('t', 0.5, { min: 0, max: 1 })],
  outputs: [OUT('v', 'vec3')],
  params: [],
  emit: (c) => `vec3 ${c.o('v')} = mix(${c.i('a')}, ${c.i('b')}, ${c.i('t')});`,
});
add({
  type: 'remap',
  label: 'Remap',
  cat: 'Math',
  inputs: [F('x', 0), F('inMin', 0), F('inMax', 1), F('outMin', 0), F('outMax', 1)],
  outputs: [OUT('v')],
  params: [pb('clamp', true)],
  emit: (c) => {
    const t = `sdiv(${c.i('x')} - ${c.i('inMin')}, ${c.i('inMax')} - ${c.i('inMin')})`;
    return `float ${c.o('v')} = mix(${c.i('outMin')}, ${c.i('outMax')}, ${c.s('clamp') ? `clamp(${t}, 0.0, 1.0)` : t});`;
  },
});
add({
  type: 'smoothstep',
  label: 'Smoothstep',
  cat: 'Math',
  inputs: [F('x', 0), F('e0', 0), F('e1', 1)],
  outputs: [OUT('v')],
  params: [],
  emit: (c) => `float ${c.o('v')} = sstep(${c.i('x')}, ${c.i('e0')}, ${c.i('e1')});`,
});
const EASES = ['smooth', 'inQuad', 'outQuad', 'inCubic', 'outCubic', 'inOutCubic', 'outExpo'];
add({
  type: 'ease',
  label: 'Ease',
  cat: 'Math',
  inputs: [F('x', 0, { min: 0, max: 1 })],
  outputs: [OUT('v')],
  params: [pe('type', EASES, 'outCubic')],
  emit: (c) => `float ${c.o('v')} = easeFn(${c.i('x')}, ${Math.max(0, EASES.indexOf(c.s('type')))});`,
});
add({
  type: 'envelope',
  label: 'Envelope',
  cat: 'Math',
  desc: 'Attack / hold / exponential decay over time',
  inputs: [
    TIME(),
    F('delay', 0, { min: 0, max: 20 }),
    F('attack', 0.05, { min: 0, max: 10 }),
    F('hold', 0, { min: 0, max: 10 }),
    F('decay', 0.6, { min: 0.01, max: 20 }),
  ],
  outputs: [OUT('v')],
  params: [],
  emit: (c) => `float ${c.o('v')} = envelopeFn(${c.i('time')}, ${c.i('delay')}, ${c.i('attack')}, ${c.i('hold')}, ${c.i('decay')});`,
});
add({
  type: 'flicker',
  label: 'Flicker',
  cat: 'Math',
  desc: 'Organic 1D time noise around 1.0',
  inputs: [F('freq', 8, { min: 0, max: 60 }), F('amount', 0.3, { min: 0, max: 1 }), F('seed', 0, { min: 0, max: 100 })],
  outputs: [OUT('v')],
  params: [],
  emit: (c) =>
    `float ${c.o('v')} = 1.0 - ${c.i('amount')} * clamp(0.5 + 0.5 * (gnoise(vec3(u_time * ${c.i('freq')}, ${c.i('seed')} * 13.1, 0.3)) * 1.6 + 0.5 * gnoise(vec3(u_time * ${c.i('freq')} * 2.7, ${c.i('seed')} * 7.7 + 4.0, 1.3))), 0.0, 1.0);`,
});

/* ================= NOISE ================= */
const NMODES = ['fbm', 'billow', 'ridged'];
add({
  type: 'noise',
  label: 'Noise',
  cat: 'Noise',
  desc: 'Gradient noise fBm, billow or ridged',
  inputs: [POS(), F('scale', 1.5, { min: 0.01, max: 20 }), F('evolve', 0.3, { min: -5, max: 5 }), F('seed', 0, { min: 0, max: 100 })],
  outputs: [OUT('v')],
  params: [pe('mode', NMODES), pi('octaves', 4, 1, 8), pf('lacunarity', 2.0, 1.2, 3.5), pf('gain', 0.5, 0.1, 0.9)],
  emit: (c) => {
    const oct = Math.max(1, Math.min(8, Math.round(c.s<number>('octaves')) - c.lod));
    const seed = c.i('seed');
    return `float ${c.o('v')} = fbm(${c.i('pos')} * ${c.i('scale')} + vec3(${seed} * 17.31, ${seed} * 5.17, ${seed} * 9.13 + u_time * ${c.i('evolve')}), ${oct}, ${c.f('lacunarity')}, ${c.f('gain')}, ${Math.max(0, NMODES.indexOf(c.s('mode')))});`;
  },
});
add({
  type: 'worley',
  label: 'Cellular',
  cat: 'Noise',
  desc: 'Worley / voronoi cells',
  inputs: [POS(), F('scale', 2, { min: 0.01, max: 20 }), F('jitter', 1, { min: 0, max: 1 }), F('evolve', 0, { min: -5, max: 5 })],
  outputs: [OUT('v')],
  params: [pe('mode', ['blobs', 'f1', 'f2-f1'])],
  emit: (c) => {
    const m = c.s<string>('mode');
    const w = `${c.uid}_w`;
    const expr = m === 'blobs' ? `1.0 - clamp(${w}.x * 1.15, 0.0, 1.0)` : m === 'f1' ? `${w}.x` : `${w}.y - ${w}.x`;
    return `vec2 ${w} = worley(${c.i('pos')} * ${c.i('scale')} + vec3(0.0, 0.0, u_time * ${c.i('evolve')}), ${c.i('jitter')});\nfloat ${c.o('v')} = ${expr};`;
  },
});
add({
  type: 'curl',
  label: 'Curl Noise',
  cat: 'Noise',
  desc: 'Divergence free vector noise (fluid-like)',
  inputs: [POS(), F('scale', 1, { min: 0.01, max: 20 }), F('amount', 1, { min: 0, max: 10 }), F('evolve', 0.2, { min: -5, max: 5 })],
  outputs: [OUT('v', 'vec3')],
  params: [pi('octaves', 2, 1, 4), pf('gain', 0.5, 0.1, 0.9)],
  emit: (c) => {
    const oct = Math.max(1, Math.round(c.s<number>('octaves')) - c.lod);
    return `vec3 ${c.o('v')} = curlFbm(${c.i('pos')} * ${c.i('scale')} + vec3(0.0, 0.0, u_time * ${c.i('evolve')}), ${oct}, 2.0, ${c.f('gain')}) * ${c.i('amount')};`;
  },
});

/* ================= SHAPE ================= */
const shape = (type: string, label: string, ports: PortDef[], expr: (c: any) => string, desc?: string) =>
  add({
    type,
    label,
    cat: 'Shape',
    desc,
    inputs: [POS(), V('center', [0, 0, 0]), ...ports],
    outputs: [OUT('d', 'float', 'sdf')],
    params: [],
    emit: (c) => `float ${c.o('d')} = ${expr(c)};`,
  });
shape(
  'sphere',
  'Sphere',
  [F('radius', 1, { min: 0, max: 20 })],
  (c) => `length(${c.i('pos')} - ${c.i('center')}) - ${c.i('radius')}`,
  'Signed distance sphere',
);
shape(
  'box',
  'Box',
  [V('size', [1, 1, 1]), F('round', 0, { min: 0, max: 5 })],
  (c) => `sdBox(${c.i('pos')} - ${c.i('center')}, ${c.i('size')}, ${c.i('round')})`,
);
shape(
  'torus',
  'Torus',
  [F('major', 1.5, { min: 0, max: 20 }), F('minor', 0.4, { min: 0, max: 10 })],
  (c) => `sdTorus(${c.i('pos')} - ${c.i('center')}, ${c.i('major')}, ${c.i('minor')})`,
);
shape(
  'cylinder',
  'Cylinder',
  [F('radius', 0.5, { min: 0, max: 20 }), F('height', 1, { min: 0, max: 20 })],
  (c) => `sdCylinder(${c.i('pos')} - ${c.i('center')}, ${c.i('radius')}, ${c.i('height')})`,
);
shape(
  'capsule',
  'Capsule',
  [F('radius', 0.4, { min: 0, max: 20 }), F('height', 0.8, { min: 0, max: 20 })],
  (c) => `sdCapsule(${c.i('pos')} - ${c.i('center')}, ${c.i('radius')}, ${c.i('height')})`,
);
shape(
  'taper',
  'Taper',
  [F('r0', 1, { min: 0, max: 20 }), F('r1', 0.2, { min: 0, max: 20 }), F('height', 3, { min: 0.01, max: 30 })],
  (c) => `sdTaper(${c.i('pos')} - ${c.i('center')}, ${c.i('r0')}, ${c.i('r1')}, ${c.i('height')})`,
  'Tapered column from centre upwards',
);
add({
  type: 'plane',
  label: 'Plane',
  cat: 'Shape',
  inputs: [POS(), F('height', 0, { min: -20, max: 20 })],
  outputs: [OUT('d', 'float', 'sdf')],
  params: [],
  emit: (c) => `float ${c.o('d')} = ${c.i('pos')}.y - ${c.i('height')};`,
});
add({
  type: 'sdfop',
  label: 'SDF Combine',
  cat: 'Shape',
  inputs: [F('a', 0), F('b', 0), F('smooth', 0.3, { min: 0, max: 5 })],
  outputs: [OUT('d', 'float', 'sdf')],
  params: [pe('mode', ['union', 'intersect', 'subtract'])],
  emit: (c) => {
    const a = c.i('a'),
      b = c.i('b'),
      k = c.i('smooth'),
      m = c.s<string>('mode');
    const e = m === 'union' ? `smin(${a}, ${b}, ${k})` : m === 'intersect' ? `smax(${a}, ${b}, ${k})` : `smax(${a}, -(${b}), ${k})`;
    return `float ${c.o('d')} = ${e};`;
  },
});
add({
  type: 'falloff',
  label: 'SDF to Density',
  cat: 'Shape',
  desc: '1 inside, 0 outside, soft edge',
  inputs: [F('d', 0), F('offset', 0, { min: -5, max: 5 }), F('soft', 0.6, { min: 0.001, max: 10 })],
  outputs: [OUT('v')],
  params: [],
  emit: (c) => `float ${c.o('v')} = sstep(${c.i('d')} - ${c.i('offset')}, ${c.i('soft')} * 0.5, -${c.i('soft')} * 0.5);`,
});

/* ================= SPACE ================= */
add({
  type: 'transform',
  label: 'Transform',
  cat: 'Space',
  desc: 'Move / rotate / scale / scroll the sample position',
  inputs: [POS(), V('translate', [0, 0, 0]), V('rotate', [0, 0, 0]), F('scale', 1, { min: 0.01, max: 50 }), V('scroll', [0, 0, 0])],
  outputs: [OUT('p', 'vec3', 'P')],
  params: [],
  emit: (c) =>
    `vec3 ${c.o('p')} = rotInv(${c.i('pos')} - ${c.i('translate')} - ${c.i('scroll')} * u_time, ${c.i('rotate')}) / max(${c.i('scale')}, 1e-4);`,
});
add({
  type: 'warp',
  label: 'Domain Warp',
  cat: 'Space',
  desc: 'Displace position by curl noise',
  inputs: [POS(), F('amount', 0.5, { min: 0, max: 10 }), F('scale', 1, { min: 0.01, max: 20 }), F('evolve', 0.3, { min: -5, max: 5 })],
  outputs: [OUT('p', 'vec3', 'P')],
  params: [pi('octaves', 2, 1, 4)],
  emit: (c) => {
    const oct = Math.max(1, Math.round(c.s<number>('octaves')) - c.lod);
    return `vec3 ${c.o('p')} = ${c.i('pos')} + curlFbm(${c.i('pos')} * ${c.i('scale')} + vec3(0.0, 0.0, u_time * ${c.i('evolve')}), ${oct}, 2.0, 0.5) * ${c.i('amount')};`;
  },
});
add({
  type: 'advect',
  label: 'Advect',
  cat: 'Space',
  desc: 'Semi-Lagrangian back-trace through a curl flow with buoyancy',
  inputs: [
    POS(),
    F('strength', 1, { min: 0, max: 10 }),
    F('scale', 0.6, { min: 0.01, max: 10 }),
    F('buoyancy', 1, { min: -10, max: 10 }),
    F('span', 3, { min: 0, max: 30 }),
    F('evolve', 0.2, { min: -5, max: 5 }),
  ],
  outputs: [OUT('p', 'vec3', 'P')],
  params: [pi('steps', 4, 1, 8)],
  emit: (c) => {
    const n = Math.max(1, Math.round(c.s<number>('steps')) - (c.lod > 1 ? 2 : 0));
    const q = `${c.uid}_q`;
    return `vec3 ${q} = ${c.i('pos')};
{
  float dtt = min(u_time, ${c.i('span')}) / ${L(n)};
  for (int i = 0; i < ${n}; i++) {
    vec3 vel = curlN(${q} * ${c.i('scale')} + vec3(0.0, 0.0, u_time * ${c.i('evolve')})) * ${c.i('strength')} + vec3(0.0, ${c.i('buoyancy')}, 0.0);
    ${q} -= vel * dtt;
  }
}
vec3 ${c.o('p')} = ${q};`;
  },
});
add({
  type: 'twist',
  label: 'Twist',
  cat: 'Space',
  inputs: [POS(), F('amount', 0.4, { min: -5, max: 5 }), F('speed', 0, { min: -5, max: 5 })],
  outputs: [OUT('p', 'vec3', 'P')],
  params: [],
  emit: (c) => {
    const p = c.i('pos'),
      a = `${c.uid}_a`;
    return `float ${a} = ${c.i('amount')} * ${p}.y + ${c.i('speed')} * u_time;\nvec3 ${c.o('p')} = vec3(cos(${a}) * ${p}.x - sin(${a}) * ${p}.z, ${p}.y, sin(${a}) * ${p}.x + cos(${a}) * ${p}.z);`;
  },
});

/* ================= COLOR ================= */
add({
  type: 'ramp',
  label: 'Color Ramp',
  cat: 'Color',
  desc: 'Gradient map: float to colour',
  inputs: [F('x', 0, { min: 0, max: 1 })],
  outputs: [OUT('c', 'vec3')],
  params: [
    pr('stops', [
      [0, '#000000'],
      [1, '#ffffff'],
    ]),
  ],
  emit: (c) => `float ${c.uid}_x = ${c.i('x')};\nvec3 ${c.o('c')} = ${c.ramp('stops', `${c.uid}_x`)};`,
});
add({
  type: 'blackbody',
  label: 'Blackbody',
  cat: 'Color',
  desc: 'Temperature 0-1 to physical emission colour',
  inputs: [F('t', 0, { min: 0, max: 1 }), F('intensity', 1, { min: 0, max: 100 })],
  outputs: [OUT('c', 'vec3')],
  params: [pf('kMin', 800, 500, 6000, 10, 'K min'), pf('kMax', 3400, 800, 12000, 10, 'K max'), pb('physical', true)],
  emit: (c) => {
    const k = `${c.uid}_k`,
      t = c.i('t');
    return `float ${k} = mix(${c.f('kMin')}, ${c.f('kMax')}, clamp(${t}, 0.0, 1.0));\nvec3 ${c.o('c')} = blackbody(${k}) * ${c.s('physical') ? `pow(${k} / max(${c.f('kMax')}, 1.0), 2.5)` : '1.0'} * ${c.i('intensity')} * sstep(${t}, 0.0, 0.04);`;
  },
});

/* ================= PYRO (generators) ================= */
add({
  type: 'fireball',
  label: 'Fireball',
  cat: 'Pyro',
  desc: 'Expanding explosion: density + temperature',
  inputs: [POS(), TIME(), V('center', [0, 1.2, 0]), F('radius', 2.8, { min: 0.1, max: 12 })],
  outputs: [OUT('dens', 'float', 'density'), OUT('heat', 'float', 'heat')],
  params: [
    pf('grow', 1.3, 0.2, 8),
    pf('rise', 3, -2, 12),
    pf('turbulence', 1, 0, 3),
    pf('detail', 1.6, 0.3, 6),
    pf('burn', 1.4, 0.1, 12, 0.05),
    pf('soot', 0.8, 0, 3),
    pf('squash', 1, 0.2, 2),
    pf('seed', 0, 0, 100),
  ],
  emit: (c) =>
    `float ${c.o('dens')}; float ${c.o('heat')};\nfx_fireball(${c.i('pos')}, ${c.i('time')}, ${c.i('center')}, ${c.i('radius')}, ${c.f('grow')}, ${c.f('rise')}, ${c.f('turbulence')}, ${c.f('detail')}, ${c.f('burn')}, ${c.f('soot')}, ${c.f('squash')}, ${c.f('seed')}, ${c.lod}, ${c.o('dens')}, ${c.o('heat')});`,
});
add({
  type: 'flame',
  label: 'Flame',
  cat: 'Pyro',
  desc: 'Steady buoyant flame with licking tongues',
  inputs: [POS(), TIME(), V('base', [0, 0, 0]), F('height', 2.2, { min: 0.1, max: 12 }), F('radius', 0.55, { min: 0.02, max: 6 })],
  outputs: [OUT('dens', 'float', 'density'), OUT('heat', 'float', 'heat'), OUT('core', 'float', 'core')],
  params: [pf('turbulence', 1, 0, 3), pf('speed', 1.7, 0, 8), pf('detail', 1.3, 0.3, 6), pf('seed', 0, 0, 100)],
  emit: (c) =>
    `float ${c.o('dens')}; float ${c.o('heat')}; float ${c.o('core')};\nfx_flame(${c.i('pos')}, ${c.i('time')}, ${c.i('base')}, ${c.i('height')}, ${c.i('radius')}, ${c.f('turbulence')}, ${c.f('speed')}, ${c.f('detail')}, ${c.f('seed')}, ${c.lod}, ${c.o('dens')}, ${c.o('heat')}, ${c.o('core')});`,
});
add({
  type: 'plume',
  label: 'Smoke Plume',
  cat: 'Pyro',
  desc: 'Rising billowing smoke column',
  inputs: [POS(), TIME(), V('base', [0, 0, 0]), F('radius', 0.7, { min: 0.05, max: 6 })],
  outputs: [OUT('dens', 'float', 'density')],
  params: [
    pf('spread', 0.32, 0, 2),
    pf('rise', 1.8, 0.2, 8),
    pf('turbulence', 1, 0, 3),
    pf('detail', 0.9, 0.2, 5),
    pv('wind', [0.5, 0, 0.1], -5, 5),
    pf('seed', 0, 0, 100),
  ],
  emit: (c) =>
    `float ${c.o('dens')};\nfx_plume(${c.i('pos')}, ${c.i('time')}, ${c.i('base')}, ${c.i('radius')}, ${c.f('spread')}, ${c.f('rise')}, ${c.f('turbulence')}, ${c.f('detail')}, ${c.v3('wind')}, ${c.f('seed')}, ${c.lod}, ${c.o('dens')});`,
});
add({
  type: 'shockwave',
  label: 'Shockwave',
  cat: 'Pyro',
  desc: 'Expanding dust shell or ground ring',
  inputs: [POS(), TIME(), V('center', [0, 0.2, 0]), F('radius', 9, { min: 0.5, max: 40 }), F('thickness', 0.7, { min: 0.05, max: 6 })],
  outputs: [OUT('dens', 'float', 'density')],
  params: [pe('mode', ['ground', 'sphere'], 'ground'), pf('speed', 1.8, 0.2, 10), pf('height', 0.9, 0.05, 6), pf('seed', 0, 0, 100)],
  emit: (c) =>
    `float ${c.o('dens')};\nfx_shock(${c.i('pos')}, ${c.i('time')}, ${c.i('center')}, ${c.i('radius')}, ${c.f('speed')}, ${c.i('thickness')}, ${c.f('height')}, ${c.s('mode') === 'ground' ? 1 : 0}, ${c.f('seed')}, ${c.lod}, ${c.o('dens')});`,
});

/* ================= PARTICLES ================= */
const EMIT_SHAPES = ['point', 'sphere', 'shell', 'disc', 'ring', 'box'];
add({
  type: 'emitter',
  label: 'Emitter',
  cat: 'Particles',
  desc: 'Stateless GPU particle source',
  inputs: [],
  outputs: [POUT()],
  params: [
    pi('count', 3000, 1, 120000),
    pe('mode', ['burst', 'continuous'], 'burst'),
    pf('delay', 0, 0, 30, 0.01),
    pf('window', 0.08, 0, 30, 0.01, 'spawn window'),
    pf('life', 2, 0.05, 30, 0.05),
    pf('lifeVar', 0.5, 0, 1),
    pe('shape', EMIT_SHAPES, 'sphere'),
    pv('position', [0, 0.6, 0]),
    pf('size', 0.4, 0, 20),
    pf('height', 0.2, 0, 20),
    pv('direction', [0, 1, 0], -1, 1, 0.01),
    pf('cone', 180, 0, 180, 1, 'cone °'),
    pf('speed', 14, 0, 100, 0.1),
    pf('speedVar', 0.6, 0, 1),
    pf('radial', 0, 0, 1, 0.01),
    pf('seed', 0, 0, 100, 1),
    pi('steps', 20, 4, 64, 'sim steps'),
  ],
  psource: (c) => {
    const cont = c.s<string>('mode') === 'continuous';
    const shp = c.s<string>('shape');
    const steps = Math.max(4, Math.min(64, Math.round(c.s<number>('steps'))));
    const delay = c.f('delay'),
      win = c.f('window'),
      size = c.f('size'),
      height = c.f('height');
    let code = `float T = u_time;
float lifeMax = ${c.f('life')};
float life = max(mix(lifeMax * (1.0 - ${c.f('lifeVar')}), lifeMax, R0.w), 0.01);
float age = 0.0; float alive = 1.0; vec4 rnd;
`;
    if (cont) {
      code += `float per = life;
float tt = T - ${delay} + R0.x * per;
float cyc = floor(tt / per);
age = tt - cyc * per;
if ((T - age) < ${delay}) alive = 0.0;
if (${win} > 0.0 && (T - age) > ${delay} + ${win}) alive = 0.0;
rnd = rand4(R0.xyz + vec3(cyc * 0.7123, cyc * 1.3317, cyc * 2.1031));
`;
    } else {
      code += `age = T - ${delay} - R0.x * ${win};
if (age < 0.0 || age > life) alive = 0.0;
rnd = rand4(R0.xyz * 37.0 + vec3(11.0, 5.0, 3.0));
`;
    }
    code += `vec3 emPos = ${c.v3('position')};
vec3 p0 = emPos;
float sang = rnd.x * TAU;
`;
    if (shp === 'sphere') code += `p0 += sphereDir(rnd.yz) * ${size} * pow(rnd.x, 0.3333);\n`;
    else if (shp === 'shell') code += `p0 += sphereDir(rnd.yz) * ${size};\n`;
    else if (shp === 'disc')
      code += `p0 += vec3(cos(sang), 0.0, sin(sang)) * sqrt(rnd.y) * ${size} + vec3(0.0, (rnd.z - 0.5) * ${height}, 0.0);\n`;
    else if (shp === 'ring') code += `p0 += vec3(cos(sang), 0.0, sin(sang)) * ${size} + vec3(0.0, (rnd.z - 0.5) * ${height}, 0.0);\n`;
    else if (shp === 'box') code += `p0 += (rnd.xyz * 2.0 - 1.0) * vec3(${size}, ${height}, ${size});\n`;
    code += `vec4 r2 = rand4(rnd.wzx * 91.7 + 1.3);
vec3 axis = normalize(${c.v3('direction')} + vec3(1e-5));
float cosMax = cos(radians(clamp(${c.f('cone')}, 0.0, 180.0)));
float cz = mix(cosMax, 1.0, r2.x);
float szc = sqrt(max(1.0 - cz * cz, 0.0));
float ph = r2.y * TAU;
vec3 upv = abs(axis.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
vec3 tx = normalize(cross(upv, axis));
vec3 ty = cross(axis, tx);
vec3 vd = tx * cos(ph) * szc + ty * sin(ph) * szc + axis * cz;
vec3 radv = p0 - emPos;
float radl = length(radv);
vec3 radd = radl > 1e-4 ? radv / radl : vd;
vd = normalize(mix(vd, radd, ${c.f('radial')}));
float spd = ${c.f('speed')} * (1.0 + (r2.z * 2.0 - 1.0) * ${c.f('speedVar')});
vec3 v0 = vd * spd;
`;
    return { code, steps };
  },
});
add({
  type: 'gravity',
  label: 'Gravity',
  cat: 'Particles',
  inputs: [PIN()],
  outputs: [POUT()],
  params: [pv('g', [0, -9.8, 0], -50, 50), pf('massVar', 0.2, 0, 1)],
  pmod: (c) => ({ accel: `a += ${c.v3('g')} * (1.0 + (rnd.w * 2.0 - 1.0) * ${c.f('massVar')});` }),
});
add({
  type: 'drag',
  label: 'Drag',
  cat: 'Particles',
  inputs: [PIN()],
  outputs: [POUT()],
  params: [pf('amount', 0.8, 0, 20), pf('variation', 0.3, 0, 1)],
  pmod: (c) => ({ damp: `v *= exp(-${c.f('amount')} * (1.0 + (rnd.z * 2.0 - 1.0) * ${c.f('variation')}) * dt);` }),
});
add({
  type: 'turbulence',
  label: 'Turbulence',
  cat: 'Particles',
  inputs: [PIN()],
  outputs: [POUT()],
  params: [
    pf('amplitude', 6, 0, 100, 0.1),
    pf('scale', 0.35, 0.01, 5),
    pi('octaves', 2, 1, 3),
    pf('evolve', 0.6, -5, 5),
    pf('ramp', 0.3, 0, 5, 0.01, 'fade-in s'),
  ],
  pmod: (c) => ({
    accel: `a += curlFbm(p * ${c.f('scale')} + vec3(0.0, 0.0, TT * ${c.f('evolve')}), ${Math.max(1, Math.round(c.s<number>('octaves')))}, 2.0, 0.5) * ${c.f('amplitude')} * smoothstep(0.0, max(${c.f('ramp')}, 1e-3), ta);`,
  }),
});
add({
  type: 'wind',
  label: 'Wind',
  cat: 'Particles',
  inputs: [PIN()],
  outputs: [POUT()],
  params: [pv('velocity', [2, 0.5, 0], -50, 50), pf('strength', 1.2, 0, 20), pf('gust', 0.8, 0, 20), pf('gustScale', 0.4, 0.01, 4)],
  pmod: (c) => ({
    accel: `a += (${c.v3('velocity')} + ${c.f('gust')} * curlN(p * ${c.f('gustScale')} + vec3(0.0, 0.0, TT * 0.5)) - v) * ${c.f('strength')};`,
  }),
});
add({
  type: 'vortex',
  label: 'Vortex',
  cat: 'Particles',
  inputs: [PIN()],
  outputs: [POUT()],
  params: [
    pv('center', [0, 0, 0]),
    pv('axis', [0, 1, 0], -1, 1, 0.01),
    pf('strength', 8, -100, 100, 0.1),
    pf('pull', 1, -50, 50, 0.1),
    pf('radius', 3, 0.1, 50),
  ],
  pmod: (c) => ({
    accel: `{
  vec3 vax = normalize(${c.v3('axis')} + vec3(1e-5));
  vec3 vrr = p - ${c.v3('center')};
  vec3 vrp = vrr - vax * dot(vrr, vax);
  float vdist = max(length(vrp), 1e-3);
  float vfall = 1.0 / (1.0 + (vdist / ${c.f('radius')}) * (vdist / ${c.f('radius')}));
  a += (cross(vax, vrp) / vdist * ${c.f('strength')} - vrp / vdist * ${c.f('pull')}) * vfall;
}`,
  }),
});
add({
  type: 'attractor',
  label: 'Attractor',
  cat: 'Particles',
  desc: 'Point force; negative strength repels',
  inputs: [PIN()],
  outputs: [POUT()],
  params: [pv('center', [0, 3, 0]), pf('strength', 20, -200, 200, 0.5), pf('radius', 5, 0.1, 50)],
  pmod: (c) => ({
    accel: `{
  vec3 ad = ${c.v3('center')} - p;
  float al = max(length(ad), 1e-3);
  a += ad / al * ${c.f('strength')} / (1.0 + (al / ${c.f('radius')}) * (al / ${c.f('radius')}));
}`,
  }),
});
add({
  type: 'fieldforce',
  label: 'Field Force',
  cat: 'Particles',
  desc: 'Use any vec3 field graph as a force field',
  inputs: [PIN(), V('field', [0, 0, 0])],
  outputs: [POUT()],
  params: [pf('strength', 6, -100, 100, 0.1)],
  pmod: (c) => ({ accel: `a += ${c.fieldFn('field')}(p) * ${c.f('strength')};` }),
});
add({
  type: 'ground',
  label: 'Ground Collision',
  cat: 'Particles',
  inputs: [PIN()],
  outputs: [POUT()],
  params: [pf('height', 0, -10, 10), pf('bounce', 0.35, 0, 1), pf('friction', 0.6, 0, 1)],
  pmod: (c) => ({
    post: `if (p.y < ${c.f('height')}) {
  p.y = ${c.f('height')};
  if (v.y < 0.0) v.y = -v.y * ${c.f('bounce')};
  if (v.y < 0.8) v.y = 0.0;
  v.xz *= exp(-${c.f('friction')} * 6.0 * dt);
}`,
  }),
});
const SHAPES = ['spark', 'point', 'smoke', 'debris'];
add({
  type: 'render',
  label: 'Particle Render',
  cat: 'Particles',
  desc: 'Sparks, glow points, smoke sprites or debris',
  inputs: [PIN()],
  outputs: [],
  sink: 'render',
  params: [
    pb('visible', true),
    pe('shape', SHAPES, 'spark'),
    pe('blend', ['add', 'alpha'], 'add', undefined, (p) => p.shape !== 'debris'),
    pf('size', 0.05, 0.001, 10, 0.001),
    pf('sizeVar', 0.5, 0, 1),
    pf('grow', 1, 0, 10, 0.05, 'end scale'),
    pf('stretch', 0.045, 0, 0.5, 0.001, 'streak s'),
    pf('intensity', 6, 0, 200, 0.1),
    pf('opacity', 1, 0, 1),
    pf('fadeIn', 0.03, 0, 1),
    pf('fadeOut', 0.4, 0, 1),
    pf('flicker', 0, 0, 1),
    pf('spin', 1, 0, 10),
    pf('lit', 0.8, 0, 1, 0.01, 'lighting'),
    pc('albedo', '#2b2622', 'albedo', (p) => p.shape === 'debris'),
    pr(
      'colors',
      [
        [0, '#fff1cc'],
        [0.25, '#ffb04a'],
        [0.65, '#ff4b14'],
        [1, '#2a0600'],
      ],
      'color over life',
    ),
  ],
});

/* ================= OUTPUT ================= */
add({
  type: 'volume',
  label: 'Volume Output',
  cat: 'Output',
  desc: 'Raymarched volume: density scatters, heat emits',
  inputs: [F('density', 0, { min: 0, max: 1 }), F('heat', 0, { min: 0, max: 1 }), V('emission', [0, 0, 0]), VC('albedo', '#cfcac4')],
  outputs: [],
  sink: 'volume',
  params: [
    pb('visible', true),
    pv('center', [0, 4.5, 0], -50, 50),
    pv('size', [14, 12, 14], 1, 80),
    pf('extinction', 4, 0, 40, 0.1),
    pf('emissive', 8, 0, 200, 0.1),
    pf('tempMin', 900, 500, 6000, 10, 'K min'),
    pf('tempMax', 3600, 800, 12000, 10, 'K max'),
    pf('anisotropy', 0.35, 0, 0.95),
    pf('shadow', 1, 0, 2),
    pf('ambient', 1, 0, 4),
    pf('fireLight', 1, 0, 4, 0.05, 'glow light'),
    pi('steps', 72, 16, 160),
    pi('lightSteps', 4, 0, 8),
  ],
});
add({
  type: 'light',
  label: 'Light Flash',
  cat: 'Output',
  desc: 'Dynamic point light with envelope',
  inputs: [],
  outputs: [],
  sink: 'light',
  params: [
    pc('color', '#ff9a4a'),
    pf('intensity', 600, 0, 20000, 1),
    pv('position', [0, 2.2, 0]),
    pf('range', 7, 0.5, 60, 0.1, 'glow range'),
    pf('delay', 0, 0, 30),
    pf('attack', 0.04, 0, 5),
    pf('sustain', 0.1, 0, 20),
    pf('decay', 1.0, 0.02, 20),
    pf('flicker', 0.2, 0, 1),
    pf('flickerSpeed', 9, 0, 40),
    pf('rise', 0, 0, 10, 0.1, 'rise m/s'),
  ],
});
add({
  type: 'shake',
  label: 'Camera Shake',
  cat: 'Output',
  inputs: [],
  outputs: [],
  sink: 'shake',
  params: [pf('amplitude', 0.3, 0, 3), pf('frequency', 14, 1, 60, 0.5), pf('decay', 0.45, 0.02, 10), pf('delay', 0, 0, 30)],
});
add({
  type: 'env',
  label: 'Environment',
  cat: 'Output',
  desc: 'Sky, sun, ground and fog',
  inputs: [],
  outputs: [],
  sink: 'env',
  params: [
    pc('skyTop', '#06080e'),
    pc('horizon', '#222b3a'),
    pe('ground', ['asphalt', 'dirt', 'concrete', 'none'], 'asphalt'),
    pf('sunAzimuth', 40, -180, 180, 1, 'sun azimuth'),
    pf('sunElevation', 24, -10, 90, 1, 'sun elevation'),
    pc('sunColor', '#ffcfa0'),
    pf('sunIntensity', 0.7, 0, 10),
    pf('ambient', 0.4, 0, 4),
    pf('fog', 0.012, 0, 0.2, 0.001),
  ],
});
add({
  type: 'post',
  label: 'Post / Camera',
  cat: 'Output',
  desc: 'Exposure, bloom, tonemap, grain, lens',
  inputs: [],
  outputs: [],
  sink: 'post',
  params: [
    pf('exposure', 0, -6, 6, 0.05, 'exposure EV'),
    pf('bloom', 0.55, 0, 3),
    pf('bloomRadius', 0.8, 0, 1.5),
    pf('bloomThreshold', 0.8, 0, 5),
    pe('tonemap', ['aces', 'neutral', 'filmic', 'linear'], 'aces'),
    pf('contrast', 1.06, 0.5, 2),
    pf('saturation', 1.05, 0, 2),
    pf('vignette', 0.4, 0, 1),
    pf('grain', 0.035, 0, 0.3, 0.001),
    pf('aberration', 0.0012, 0, 0.01, 0.0001),
    pf('fov', 32, 10, 90, 1),
  ],
});

/* ---------- registry ---------- */
const byType = new Map<string, NodeDef>(defs.map((d) => [d.type, d]));
export const NODE_DEFS = defs;
export const getDef = (type: string): NodeDef | undefined => byType.get(type);

export function defaultParams(type: string): Record<string, ParamValue> {
  const d = byType.get(type);
  const out: Record<string, ParamValue> = {};
  if (!d) return out;
  for (const p of d.params) out[p.id] = Array.isArray(p.def) ? (JSON.parse(JSON.stringify(p.def)) as ParamValue) : p.def;
  for (const i of d.inputs) {
    if (i.type !== 'particles' && i.def !== undefined && !i.auto) out[i.id] = Array.isArray(i.def) ? ([...i.def] as Vec3) : i.def;
  }
  return out;
}
