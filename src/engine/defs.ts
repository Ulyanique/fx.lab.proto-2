import type { GLink, GNode, Graph, NodeDef, ParamDef, ParamValue, RampStop } from './types';

type Extra = Partial<ParamDef>;
const F = (key: string, label: string, def: number, min?: number, max?: number, step = 0.01, o: Extra = {}): ParamDef => ({
  key, label, type: 'float', def, min, max, step, ...o,
});
const S = (key: string, label: string, options: string[], def: string, o: Extra = {}): ParamDef => ({
  key, label, type: 'select', options, def, ...o,
});
const B = (key: string, label: string, def: boolean): ParamDef => ({ key, label, type: 'bool', def });
const C = (key: string, label: string, def: string): ParamDef => ({ key, label, type: 'color', def });
const R = (key: string, label: string, def: RampStop[]): ParamDef => ({ key, label, type: 'ramp', def });

export const SHAPES = ['Point', 'Sphere', 'Hemisphere', 'Disc', 'Ring', 'Box'];
export const RENDER_TYPES = ['Smoke', 'Fire', 'Spark', 'Flash', 'Shockwave', 'Glow', 'Debris'];

const DEFAULT_RAMP: RampStop[] = [
  { p: 0, c: '#1a0400' },
  { p: 0.35, c: '#c8420a' },
  { p: 0.7, c: '#ffae3a' },
  { p: 1, c: '#fff4d8' },
];

const list: NodeDef[] = [
  {
    type: 'emitter', title: 'Emitter', cat: 'Emitter', out: 'particles',
    params: [
      S('shape', 'Shape', SHAPES, 'Sphere', { socket: false }),
      F('size', 'Shape Size', 0.3, 0, 20),
      F('surface', 'Surface', 0, 0, 1, 0.01, { when: { key: 'shape', in: ['Sphere', 'Hemisphere', 'Disc'] } }),
      F('px', 'Pos X', 0, -20, 20), F('py', 'Pos Y', 0, -2, 20), F('pz', 'Pos Z', 0, -20, 20),
      F('rate', 'Rate /s', 60, 0, 1000, 1),
      F('burst', 'Burst', 0, 0, 5000, 1),
      F('delay', 'Delay', 0, 0, 30, 0.01, { socket: false }),
      F('duration', 'Duration', 0, 0, 30, 0.01, { socket: false }),
      F('life', 'Life', 2, 0.05, 30),
      F('lifeVar', 'Life Var', 0.3, 0, 1),
      S('dirMode', 'Direction', ['Up', 'Radial'], 'Up', { socket: false }),
      F('speed', 'Speed', 1, 0, 60),
      F('speedVar', 'Speed Var', 0.3, 0, 1),
      F('spread', 'Spread °', 30, 0, 180, 1),
      F('psize', 'Size', 0.5, 0.001, 10),
      F('psizeVar', 'Size Var', 0.3, 0, 1),
      F('temp', 'Temperature', 1, 0, 4),
      F('tempVar', 'Temp Var', 0.2, 0, 1),
      F('cooling', 'Cooling', 0.5, 0, 6),
      F('spin', 'Spin', 0, -20, 20),
      F('randRot', 'Rand Rot', 1, 0, 1),
      F('max', 'Max Count', 4000, 1, 40000, 1, { socket: false }),
      F('seed', 'Seed', 1, 0, 9999, 1, { socket: false }),
    ],
  },
  { type: 'force', title: 'Force', cat: 'Modifier', in: { type: 'particles', label: 'Particles' }, out: 'particles',
    params: [F('fx', 'Force X', 0, -50, 50), F('fy', 'Force Y', -9.8, -50, 50), F('fz', 'Force Z', 0, -50, 50)] },
  { type: 'drag', title: 'Drag', cat: 'Modifier', in: { type: 'particles', label: 'Particles' }, out: 'particles',
    params: [F('amount', 'Amount', 1, 0, 10)] },
  { type: 'turbulence', title: 'Turbulence', cat: 'Modifier', in: { type: 'particles', label: 'Particles' }, out: 'particles',
    params: [
      F('strength', 'Strength', 2, 0, 40), F('scale', 'Scale', 0.8, 0.02, 6), F('speed', 'Evolution', 0.4, 0, 4),
      F('detail', 'Detail', 0.5, 0, 1), F('ageBias', 'Age Bias', 0, 0, 1),
    ] },
  { type: 'buoyancy', title: 'Buoyancy', cat: 'Modifier', in: { type: 'particles', label: 'Particles' }, out: 'particles',
    params: [F('lift', 'Heat Lift', 3, -20, 20), F('base', 'Base Lift', 0, -20, 20)] },
  { type: 'vortex', title: 'Vortex', cat: 'Modifier', in: { type: 'particles', label: 'Particles' }, out: 'particles',
    params: [
      F('cx', 'Center X', 0, -20, 20), F('cz', 'Center Z', 0, -20, 20), F('strength', 'Swirl', 4, -40, 40),
      F('pull', 'Pull', 0, -40, 40), F('radius', 'Radius', 2, 0.05, 30),
    ] },
  { type: 'pointforce', title: 'Point Force', cat: 'Modifier', in: { type: 'particles', label: 'Particles' }, out: 'particles',
    params: [
      F('px', 'Pos X', 0, -20, 20), F('py', 'Pos Y', 1, -2, 20), F('pz', 'Pos Z', 0, -20, 20),
      F('strength', 'Strength', 5, -100, 100), F('radius', 'Radius', 3, 0, 30),
    ] },
  { type: 'wind', title: 'Wind', cat: 'Modifier', in: { type: 'particles', label: 'Particles' }, out: 'particles',
    params: [
      F('wx', 'Wind X', 1, -20, 20), F('wy', 'Wind Y', 0, -20, 20), F('wz', 'Wind Z', 0, -20, 20),
      F('gust', 'Gust', 0.5, 0, 2), F('gustFreq', 'Gust Freq', 0.3, 0, 5), F('influence', 'Influence', 1, 0, 10),
    ] },
  { type: 'ground', title: 'Ground', cat: 'Modifier', in: { type: 'particles', label: 'Particles' }, out: 'particles',
    params: [F('height', 'Height', 0, -2, 10), F('bounce', 'Bounce', 0.4, 0, 1), F('friction', 'Friction', 0.3, 0, 1), B('kill', 'Kill On Hit', false)] },
  { type: 'size', title: 'Size Over Life', cat: 'Modifier', in: { type: 'particles', label: 'Particles' }, out: 'particles',
    params: [F('start', 'Start ×', 1, 0, 10), F('end', 'End ×', 0.3, 0, 10), F('curve', 'Curve', 1, 0.1, 5)] },
  {
    type: 'render', title: 'Render', cat: 'Render', in: { type: 'particles', label: 'Particles' }, out: 'layer',
    params: [
      S('type', 'Material', RENDER_TYPES, 'Smoke', { socket: false }),
      S('orient', 'Orientation', ['Billboard', 'Ground'], 'Billboard', { socket: false }),
      R('ramp', 'Color Ramp', DEFAULT_RAMP),
      S('rampSrc', 'Ramp By', ['Age', 'Heat'], 'Heat', { socket: false }),
      F('intensity', 'Intensity', 1.5, 0, 40),
      F('hdr', 'Core Boost', 1, 0, 8),
      F('opacity', 'Opacity', 1, 0, 1),
      F('additive', 'Additive', 0.8, 0, 1),
      F('fadeIn', 'Fade In', 0.08, 0, 1),
      F('fadeOut', 'Fade Out', 0.5, 0, 1),
      F('erode', 'Erosion', 0.6, 0, 1, 0.01, { when: { key: 'type', in: ['Smoke', 'Fire'] } }),
      F('detail', 'Detail', 1.1, 0, 2, 0.01, { when: { key: 'type', in: ['Smoke', 'Fire', 'Debris'] } }),
      F('warp', 'Warp', 0.5, 0, 1.5, 0.01, { when: { key: 'type', in: ['Smoke', 'Fire', 'Debris'] } }),
      F('scale', 'Noise Scale', 1, 0.2, 4, 0.01, { when: { key: 'type', in: ['Smoke', 'Fire', 'Debris'] } }),
      F('stretch', 'Streak', 0.05, 0, 1, 0.005, { when: { key: 'type', in: ['Spark'] } }),
      F('lit', 'Lighting', 1, 0, 1, 0.01, { when: { key: 'type', in: ['Smoke', 'Debris'] } }),
      F('emissive', 'Heat Glow', 0, 0, 10, 0.01, { when: { key: 'type', in: ['Smoke', 'Debris'] } }),
      F('soft', 'Ground Fade', 0.1, 0, 3),
      F('order', 'Order', 0, -10, 10, 1, { socket: false }),
    ],
  },
  {
    type: 'light', title: 'Light', cat: 'Render', out: 'layer',
    params: [
      F('px', 'Pos X', 0, -20, 20), F('py', 'Pos Y', 1, -2, 20), F('pz', 'Pos Z', 0, -20, 20),
      C('color', 'Color', '#ff9a45'), F('intensity', 'Intensity', 50, 0, 5000, 0.1),
    ],
  },
  // ---------- scalar generators ----------
  { type: 'value', title: 'Value', cat: 'Value', out: 'float', params: [F('v', 'Value', 1, -1000, 1000, 0.001)] },
  { type: 'time', title: 'Time', cat: 'Value', out: 'float', params: [F('speed', 'Speed', 1, -10, 10), F('offset', 'Offset', 0, -100, 100)] },
  { type: 'sine', title: 'Sine', cat: 'Value', out: 'float', params: [F('freq', 'Frequency', 1, 0, 30), F('amp', 'Amplitude', 1, -100, 100), F('offset', 'Offset', 0, -100, 100), F('phase', 'Phase', 0, 0, 1)] },
  { type: 'noise', title: 'Noise', cat: 'Value', out: 'float', params: [F('freq', 'Frequency', 2, 0, 60), F('amp', 'Amplitude', 0.3, -100, 100), F('offset', 'Offset', 1, -100, 100), F('octaves', 'Octaves', 3, 1, 4, 1), F('seed', 'Seed', 0, 0, 100, 1)] },
  { type: 'envelope', title: 'Envelope', cat: 'Value', out: 'float', params: [F('delay', 'Delay', 0, 0, 30), F('attack', 'Attack', 0.05, 0, 10), F('hold', 'Hold', 0.05, 0, 10), F('decay', 'Decay', 1, 0.01, 30), F('curve', 'Curve', 2, 0.1, 8), F('amp', 'Amplitude', 1, -5000, 5000, 0.1)] },
  { type: 'math', title: 'Math', cat: 'Value', out: 'float', params: [S('op', 'Operation', ['Add', 'Sub', 'Mul', 'Div', 'Min', 'Max', 'Pow'], 'Mul', { socket: false }), F('a', 'A', 1, -1000, 1000, 0.001), F('b', 'B', 1, -1000, 1000, 0.001)] },
  { type: 'remap', title: 'Remap', cat: 'Value', out: 'float', params: [F('x', 'Input', 0, -1000, 1000, 0.001), F('inMin', 'In Min', 0, -1000, 1000), F('inMax', 'In Max', 1, -1000, 1000), F('outMin', 'Out Min', 0, -1000, 1000), F('outMax', 'Out Max', 1, -1000, 1000), B('clamp', 'Clamp', true)] },
  // ---------- output ----------
  {
    type: 'output', title: 'Output', cat: 'Output', in: { type: 'layer', label: 'Layers', multi: true },
    params: [
      F('loop', 'Loop (s)', 0, 0, 60, 0.01, { socket: false }),
      F('exposure', 'Exposure', 1, 0.05, 6),
      F('bloom', 'Bloom', 0.7, 0, 3),
      F('bloomRadius', 'Bloom Radius', 0.7, 0, 1),
      F('bloomThreshold', 'Bloom Thresh', 0.8, 0, 4),
      F('ambient', 'Ambient', 0.15, 0, 3),
      F('sun', 'Sun', 0.3, 0, 6),
      F('sunAz', 'Sun Azimuth', 40, -180, 180, 1),
      F('sunEl', 'Sun Elevation', 35, 0, 90, 1),
      C('sunColor', 'Sun Color', '#a9bcff'),
      C('bgColor', 'Background', '#05070b'),
      F('fog', 'Fog', 0.03, 0, 0.5, 0.001),
      S('ground', 'Ground', ['None', 'Concrete', 'Grid'], 'Concrete', { socket: false }),
      F('vignette', 'Vignette', 0.6, 0, 2),
      F('grain', 'Grain', 0.05, 0, 0.5),
      F('aberration', 'Aberration', 0.15, 0, 2),
    ],
  },
];

export const DEFS: Record<string, NodeDef> = Object.fromEntries(list.map((d) => [d.type, d]));
export const DEF_LIST = list;

export function defaultParams(type: string): Record<string, ParamValue> {
  const d = DEFS[type];
  const out: Record<string, ParamValue> = {};
  if (!d) return out;
  for (const p of d.params) out[p.key] = Array.isArray(p.def) ? p.def.map((s) => ({ ...s })) : p.def;
  return out;
}

export function isFloatSocket(p: ParamDef) {
  return p.type === 'float' && p.socket !== false;
}

export function visibleParams(def: NodeDef, params: Record<string, ParamValue>): ParamDef[] {
  return def.params.filter((p) => !p.when || p.when.in.includes(String(params[p.when.key] ?? defaultParams(def.type)[p.when.key])));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function normalizeParam(value: unknown, p: ParamDef): ParamValue {
  switch (p.type) {
    case 'float': return Math.max(p.min ?? -Infinity, Math.min(p.max ?? Infinity, finite(value, p.def as number)));
    case 'bool': return typeof value === 'boolean' ? value : p.def;
    case 'select': return typeof value === 'string' && p.options?.includes(value) ? value : p.def;
    case 'color': return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : p.def;
    case 'ramp': {
      const stops = Array.isArray(value) ? value.filter((s): s is RampStop =>
        isRecord(s) && typeof s.p === 'number' && Number.isFinite(s.p) &&
        typeof s.c === 'string' && /^#[0-9a-f]{6}$/i.test(s.c),
      ).map((s) => ({ p: Math.max(0, Math.min(1, s.p)), c: s.c })).sort((a, b) => a.p - b.p) : [];
      return stops.length >= 2 ? stops : (p.def as RampStop[]).map((s) => ({ ...s }));
    }
  }
}

/** Shared by import and interactive wiring: types, cardinality and DAG invariant. */
export function canConnect(g: Graph, from: string, to: string, port: string): boolean {
  if (from === to) return false;
  const source = g.nodes.find((n) => n.id === from);
  const target = g.nodes.find((n) => n.id === to);
  if (!source || !target) return false;
  const a = Object.hasOwn(DEFS, source.type) ? DEFS[source.type] : undefined;
  const b = Object.hasOwn(DEFS, target.type) ? DEFS[target.type] : undefined;
  if (!a?.out || !b) return false;
  const input = port === 'in' ? b.in?.type : b.params.find((p) => p.key === port && isFloatSocket(p)) && 'float';
  if (input !== a.out) return false;
  if (g.links.some((l) => l.from === from && l.to === to && l.port === port)) return false;
  const seen = new Set<string>();
  const stack = [from];
  while (stack.length) {
    const id = stack.pop()!;
    if (id === to) return false;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const l of g.links) if (l.to === id) stack.push(l.from);
  }
  return true;
}

/** Validate the envelope, repair known nodes, and drop invalid or cyclic links. */
export function normalizeGraph(value: unknown): Graph {
  if (!isRecord(value) || !Array.isArray(value.nodes) || !Array.isArray(value.links)) {
    throw new Error('Effect must contain nodes and links arrays');
  }
  if (value.version !== undefined && value.version !== 1) throw new Error('Unsupported effect version');
  const nodes: GNode[] = [];
  const ids = new Set<string>();
  for (const n of value.nodes) {
    if (!isRecord(n) || typeof n.type !== 'string' || !Object.hasOwn(DEFS, n.type)) continue;
    if (typeof n.id !== 'string' || !n.id || n.id.includes('|') || ids.has(n.id)) continue;
    ids.add(n.id);
    const params = isRecord(n.params) ? n.params : {};
    nodes.push({
      id: n.id, type: n.type, x: finite(n.x, 0), y: finite(n.y, 0),
      params: Object.fromEntries(DEFS[n.type].params.map((p) => [p.key, normalizeParam(params[p.key], p)])),
      collapsed: n.collapsed === true,
    });
  }
  const graph: Graph = { version: 1, name: typeof value.name === 'string' ? value.name : 'Untitled', nodes, links: [] };
  const linkIds = new Set<string>();
  for (const [i, l] of value.links.entries()) {
    if (!isRecord(l) || typeof l.from !== 'string' || typeof l.to !== 'string') continue;
    const port = typeof l.port === 'string' ? l.port : 'in';
    if (!canConnect(graph, l.from, l.to, port)) continue;
    const target = nodes.find((n) => n.id === l.to)!;
    if (!(port === 'in' && DEFS[target.type].in?.multi) && graph.links.some((k) => k.to === l.to && k.port === port)) continue;
    let id = typeof l.id === 'string' && l.id ? l.id : 'l' + i;
    while (linkIds.has(id)) id += '_';
    linkIds.add(id);
    const link: GLink = { id, from: l.from, to: l.to, port };
    graph.links.push(link);
  }
  return graph;
}
