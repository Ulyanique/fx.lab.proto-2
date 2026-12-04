import type { EmitCtx, FxGraph, GraphNode, NodeDef, PortDef, PortType, RampStop, Vec3 } from './types';
import { getDef } from './nodes';

export function hexToLinear(hex: string): Vec3 {
  let h = String(hex || '#000000').replace('#', '');
  if (h.length === 3)
    h = h
      .split('')
      .map((x) => x + x)
      .join('');
  h = h.padEnd(6, '0');
  const n = parseInt(h.slice(0, 6), 16) || 0;
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return [lin(((n >> 16) & 255) / 255), lin(((n >> 8) & 255) / 255), lin((n & 255) / 255)];
}

export interface GraphIndex {
  g: FxGraph;
  nodes: Map<string, GraphNode>;
  idx: Map<string, number>;
  inEdge: Map<string, [string, string]>;
}

export function indexGraph(g: FxGraph): GraphIndex {
  const nodes = new Map<string, GraphNode>();
  const idx = new Map<string, number>();
  g.nodes.forEach((n, i) => {
    nodes.set(n.id, n);
    idx.set(n.id, i);
  });
  const inEdge = new Map<string, [string, string]>();
  for (const e of g.edges) {
    const [fn, fp] = splitRef(e.from);
    inEdge.set(e.to, [fn, fp]);
  }
  return { g, nodes, idx, inEdge };
}

export function splitRef(ref: string): [string, string] {
  const i = ref.indexOf('.');
  return [ref.slice(0, i), ref.slice(i + 1)];
}

/** Packs all numeric shader parameters into vec4 uniform slots so slider drags never recompile. */
export class SlotTable {
  count = 0;
  keys = new Map<string, number>();
  entries: { nodeId: string; get: (n: GraphNode) => number }[] = [];

  alloc(key: string, nodeId: string, get: (n: GraphNode) => number): number {
    const ex = this.keys.get(key);
    if (ex !== undefined) return ex;
    const i = this.count++;
    this.keys.set(key, i);
    this.entries.push({ nodeId, get });
    return i;
  }
  static expr(i: number): string {
    return `u_p[${i >> 2}].${'xyzw'[i & 3]}`;
  }
  get vec4Count(): number {
    return Math.max(1, Math.ceil(this.count / 4));
  }
  makeBuffer(): Float32Array {
    return new Float32Array(this.vec4Count * 4);
  }
  fill(buf: Float32Array, nodes: Map<string, GraphNode>) {
    for (let i = 0; i < this.entries.length; i++) {
      const e = this.entries[i];
      const n = nodes.get(e.nodeId);
      let v = 0;
      if (n) {
        try {
          v = e.get(n);
        } catch {
          v = 0;
        }
      }
      buf[i] = Number.isFinite(v) ? v : 0;
    }
  }
}

function cast(expr: string, from: PortType, to: PortType): string {
  if (from === to) return expr;
  if (from === 'float' && to === 'vec3') return `vec3(${expr})`;
  if (from === 'vec3' && to === 'float') return `dot(${expr}, vec3(0.3333333))`;
  return expr;
}

const num = (v: any, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

export class FieldCompiler {
  lines: string[] = [];
  done = new Set<string>();
  active = new Set<string>();
  constructor(
    readonly gi: GraphIndex,
    readonly table: SlotTable,
    readonly lod: number,
    readonly funcs: string[],
    readonly prefix: string,
  ) {}

  vname(nodeId: string, port: string) {
    return `v${this.gi.idx.get(nodeId)}_${port}`;
  }

  inputExpr(node: GraphNode, port: PortDef): string {
    const src = this.gi.inEdge.get(`${node.id}.${port.id}`);
    if (src) {
      const sn = this.gi.nodes.get(src[0]);
      const sd = sn && getDef(sn.type);
      const sp = sd?.outputs.find((o) => o.id === src[1]);
      if (sn && sd && sp && sd.emit) {
        this.emitNode(sn);
        return cast(this.vname(sn.id, sp.id), sp.type, port.type);
      }
    }
    if (port.auto === 'P') return 'P';
    if (port.auto === 'time') return 'u_time';
    const nid = node.id;
    if (port.type === 'float') {
      const s = this.table.alloc(`${nid}:${port.id}`, nid, (n) => num(n.params[port.id], num(port.def as number)));
      return SlotTable.expr(s);
    }
    const comps: string[] = [];
    for (let k = 0; k < 3; k++) {
      const s = this.table.alloc(`${nid}:${port.id}:${k}`, nid, (n) => {
        const v = n.params[port.id] ?? port.def;
        if (port.color || typeof v === 'string') return hexToLinear(String(v))[k];
        return Array.isArray(v) ? num(v[k]) : 0;
      });
      comps.push(SlotTable.expr(s));
    }
    return `vec3(${comps.join(', ')})`;
  }

  emitNode(node: GraphNode) {
    if (this.done.has(node.id)) return;
    if (this.active.has(node.id)) throw new Error('Cycle detected in graph');
    const def = getDef(node.type);
    if (!def || !def.emit) return;
    this.active.add(node.id);
    const code = def.emit(makeCtx(node, def, this));
    this.active.delete(node.id);
    this.lines.push(code);
    this.done.add(node.id);
  }
}

export function makeCtx(node: GraphNode, def: NodeDef, fc: FieldCompiler): EmitCtx {
  const nid = node.id;
  const uid = `u${fc.gi.idx.get(nid)}`;
  const pdef = (id: string) => def.params.find((p) => p.id === id);
  const raw = (id: string) => node.params[id] ?? pdef(id)?.def;
  const ctx: EmitCtx = {
    id: nid,
    uid,
    lod: fc.lod,
    i(port) {
      const p = def.inputs.find((x) => x.id === port);
      if (!p) return '0.0';
      return fc.inputExpr(node, p);
    },
    o(port) {
      return fc.vname(nid, port);
    },
    f(param) {
      const d = pdef(param);
      const s = fc.table.alloc(`${nid}:${param}`, nid, (n) => num(n.params[param], num(d?.def as number)));
      return SlotTable.expr(s);
    },
    v3(param) {
      const d = pdef(param);
      const comps: string[] = [];
      for (let k = 0; k < 3; k++) {
        const s = fc.table.alloc(`${nid}:${param}:${k}`, nid, (n) => {
          const v = n.params[param] ?? d?.def;
          if (d?.kind === 'color' || typeof v === 'string') return hexToLinear(String(v))[k];
          return Array.isArray(v) ? num(v[k]) : 0;
        });
        comps.push(SlotTable.expr(s));
      }
      return `vec3(${comps.join(', ')})`;
    },
    s<T = any>(param: string): T {
      return raw(param) as T;
    },
    ramp(param, x) {
      const stops = (raw(param) as RampStop[]) || [[0, '#000000']];
      const n = Math.max(1, stops.length);
      const posE: string[] = [];
      const colE: string[] = [];
      for (let k = 0; k < n; k++) {
        posE.push(
          SlotTable.expr(
            fc.table.alloc(`${nid}:${param}:p${k}`, nid, (nd) => num((nd.params[param] as RampStop[])?.[k]?.[0], k / Math.max(1, n - 1))),
          ),
        );
        const cs: string[] = [];
        for (let j = 0; j < 3; j++) {
          cs.push(
            SlotTable.expr(
              fc.table.alloc(
                `${nid}:${param}:c${k}${j}`,
                nid,
                (nd) => hexToLinear((nd.params[param] as RampStop[])?.[k]?.[1] ?? '#000000')[j],
              ),
            ),
          );
        }
        colE.push(`vec3(${cs.join(', ')})`);
      }
      let expr = colE[0];
      for (let k = 0; k < n - 1; k++) {
        expr = `mix(${expr}, ${colE[k + 1]}, clamp((${x} - ${posE[k]}) / max(${posE[k + 1]} - ${posE[k]}, 1e-4), 0.0, 1.0))`;
      }
      return expr;
    },
    fieldFn(port) {
      const p = def.inputs.find((x) => x.id === port)!;
      const sub = new FieldCompiler(fc.gi, fc.table, fc.lod, fc.funcs, fc.prefix);
      const expr = sub.inputExpr(node, p);
      const name = `${fc.prefix}ff${fc.gi.idx.get(nid)}`;
      fc.funcs.push(`vec3 ${name}(vec3 P) {\n${sub.lines.join('\n')}\n  return ${expr};\n}`);
      return name;
    },
  };
  return ctx;
}

/* ============================ Volume ============================ */
export interface VolumeProgram {
  node: GraphNode;
  table: SlotTable;
  code: string;
}

export function compileVolume(gi: GraphIndex, node: GraphNode): VolumeProgram {
  const def = getDef('volume')!;
  const table = new SlotTable();
  const funcs: string[] = [];
  const port = (id: string) => def.inputs.find((p) => p.id === id)!;

  const full = new FieldCompiler(gi, table, 0, funcs, 'vol_');
  const dens = full.inputExpr(node, port('density'));
  const heat = full.inputExpr(node, port('heat'));
  const emis = full.inputExpr(node, port('emission'));
  const alb = full.inputExpr(node, port('albedo'));

  const lite = new FieldCompiler(gi, table, 2, funcs, 'volL_');
  const dl = lite.inputExpr(node, port('density'));

  const code = `
${funcs.join('\n')}
void fieldAll(vec3 P, out float oDens, out float oHeat, out vec3 oEmis, out vec3 oAlb) {
${full.lines.join('\n')}
  oDens = ${dens};
  oHeat = ${heat};
  oEmis = ${emis};
  oAlb = ${alb};
}
float fieldDensLod(vec3 P) {
${lite.lines.join('\n')}
  return max(${dl}, 0.0);
}
`;
  return { node, table, code };
}

/* ============================ Particles ============================ */
export interface ParticleProgram {
  emitter: GraphNode;
  render: GraphNode;
  table: SlotTable;
  funcs: string;
  emitCode: string;
  simCode: string;
  steps: number;
  renderCtx: EmitCtx;
}

export function compileParticles(gi: GraphIndex, render: GraphNode): ParticleProgram | null {
  const mods: GraphNode[] = [];
  let emitter: GraphNode | null = null;
  let cur = gi.inEdge.get(`${render.id}.in`);
  let guard = 0;
  while (cur && guard++ < 128) {
    const n = gi.nodes.get(cur[0]);
    const d = n && getDef(n.type);
    if (!n || !d) break;
    if (d.psource) {
      emitter = n;
      break;
    }
    if (d.pmod) {
      mods.unshift(n);
      cur = gi.inEdge.get(`${n.id}.in`);
    } else break;
  }
  if (!emitter) return null;

  const table = new SlotTable();
  const funcs: string[] = [];
  const fc = new FieldCompiler(gi, table, 1, funcs, 'prt_');
  const ed = getDef(emitter.type)!;
  const em = ed.psource!(makeCtx(emitter, ed, fc));
  let accel = '';
  let damp = '';
  let post = '';
  for (const m of mods) {
    const md = getDef(m.type)!;
    const code = md.pmod!(makeCtx(m, md, fc));
    if (code.accel) accel += code.accel + '\n';
    if (code.damp) damp += code.damp + '\n';
    if (code.post) post += code.post + '\n';
  }
  const simCode = `vec3 p = p0;
vec3 v = v0;
float dt = age / float(${em.steps});
for (int si = 0; si < ${em.steps}; si++) {
  float ta = (float(si) + 0.5) * dt;
  float TT = (T - age) + ta;
  vec3 a = vec3(0.0);
  ${accel}
  v += a * dt;
  ${damp}
  p += v * dt;
  ${post}
}`;
  const rd = getDef(render.type)!;
  return {
    emitter,
    render,
    table,
    funcs: funcs.join('\n'),
    emitCode: em.code,
    simCode,
    steps: em.steps,
    renderCtx: makeCtx(render, rd, fc),
  };
}
