import type { FxGraph, GraphEdge, GraphNode, ParamValue, PortType, RampStop } from './types';
import { defaultParams, getDef } from './nodes';
import { splitRef } from './compile';

export function emptyGraph(name = 'Untitled'): FxGraph {
  return { format: 'fxlab', version: 1, name, duration: 6, loop: true, nodes: [], edges: [] };
}

export function portType(nodeType: string, portId: string, dir: 'in' | 'out'): PortType | undefined {
  const d = getDef(nodeType);
  if (!d) return undefined;
  return (dir === 'in' ? d.inputs : d.outputs).find((p) => p.id === portId)?.type;
}

export function compatible(a: PortType | undefined, b: PortType | undefined): boolean {
  if (!a || !b) return false;
  if (a === 'particles' || b === 'particles') return a === b;
  return true;
}

/** true if connecting `from` -> `to` would create a cycle */
export function wouldCycle(edges: { source: string; target: string }[], from: string, to: string): boolean {
  if (from === to) return true;
  const adj = new Map<string, string[]>();
  for (const e of edges) {
    if (!adj.has(e.source)) adj.set(e.source, []);
    adj.get(e.source)!.push(e.target);
  }
  const seen = new Set<string>();
  const st = [to];
  while (st.length) {
    const n = st.pop()!;
    if (n === from) return true;
    if (seen.has(n)) continue;
    seen.add(n);
    for (const m of adj.get(n) ?? []) st.push(m);
  }
  return false;
}

/** Stable signature of everything that requires a shader rebuild. */
export function structureSig(g: FxGraph): string {
  const SKIP = ['env', 'post', 'light', 'shake'];
  const nodes = [...g.nodes]
    .filter((n) => !SKIP.includes(getDef(n.type)?.sink ?? ''))
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map((n) => {
      const d = getDef(n.type);
      const st: unknown[] = [];
      if (d) {
        for (const p of d.params) {
          const v = n.params[p.id] ?? p.def;
          if (p.kind === 'int' || p.kind === 'enum' || p.kind === 'bool') st.push(v);
          else if (p.kind === 'ramp') st.push((v as RampStop[]).length);
        }
      }
      return [n.id, n.type, st];
    });
  const edges = [...g.edges].map((e) => e.from + '>' + e.to).sort();
  return JSON.stringify([nodes, edges]);
}

export function newNodeId(existing: Iterable<string>, type: string): string {
  const set = new Set(existing);
  let i = 1;
  while (set.has(`${type}${i}`)) i++;
  return `${type}${i}`;
}

function cleanParams(type: string, params: Record<string, ParamValue> | undefined): Record<string, ParamValue> {
  const base = defaultParams(type);
  const out: Record<string, ParamValue> = { ...base };
  if (params) for (const k of Object.keys(params)) if (k in base) out[k] = params[k];
  return out;
}

/** Validate + migrate arbitrary JSON into an FxGraph (drops unknown nodes, fills defaults). */
export function normalizeGraph(raw: any): FxGraph {
  const g = emptyGraph(typeof raw?.name === 'string' ? raw.name : 'Untitled');
  if (typeof raw?.duration === 'number') g.duration = Math.max(0, raw.duration);
  if (typeof raw?.loop === 'boolean') g.loop = raw.loop;
  if (raw?.camera && Array.isArray(raw.camera.pos) && Array.isArray(raw.camera.target)) {
    g.camera = { pos: raw.camera.pos, target: raw.camera.target, fov: Number(raw.camera.fov) || 32 };
  }
  const ids = new Set<string>();
  for (const n of Array.isArray(raw?.nodes) ? raw.nodes : []) {
    if (!n || typeof n.id !== 'string' || !getDef(n.type) || ids.has(n.id) || n.id.includes('.')) continue;
    ids.add(n.id);
    g.nodes.push({ id: n.id, type: n.type, x: Number(n.x) || 0, y: Number(n.y) || 0, params: cleanParams(n.type, n.params) });
  }
  const byId = new Map(g.nodes.map((n) => [n.id, n]));
  const used = new Set<string>();
  const edges: GraphEdge[] = [];
  for (const e of Array.isArray(raw?.edges) ? raw.edges : []) {
    if (!e || typeof e.from !== 'string' || typeof e.to !== 'string' || !e.from.includes('.') || !e.to.includes('.')) continue;
    const [fn, fp] = splitRef(e.from);
    const [tn, tp] = splitRef(e.to);
    const a = byId.get(fn);
    const b = byId.get(tn);
    if (!a || !b) continue;
    if (!compatible(portType(a.type, fp, 'out'), portType(b.type, tp, 'in'))) continue;
    if (used.has(e.to)) continue;
    used.add(e.to);
    edges.push({ from: e.from, to: e.to });
  }
  // cycle removal
  const acc: GraphEdge[] = [];
  for (const e of edges) {
    const [fn] = splitRef(e.from);
    const [tn] = splitRef(e.to);
    const ee = acc.map((x) => ({ source: splitRef(x.from)[0], target: splitRef(x.to)[0] }));
    if (!wouldCycle(ee, fn, tn)) acc.push(e);
  }
  g.edges = acc;
  return g;
}

/** Rough node height estimate used for auto layout. */
export function estimateHeight(n: GraphNode): number {
  const d = getDef(n.type);
  if (!d) return 80;
  let h = 30;
  h += (d.inputs.length + d.outputs.length) * 20;
  for (const p of d.params) h += p.kind === 'ramp' ? 62 : 20;
  return h + 8;
}

/** Layered layout: every connected component gets its own band, isolated nodes sit in a final row. */
export function autoLayout(g: FxGraph): FxGraph {
  const ids = g.nodes.map((n) => n.id);
  const parents = new Map<string, string[]>();
  const adj = new Map<string, Set<string>>();
  for (const id of ids) adj.set(id, new Set());
  for (const e of g.edges) {
    const [fn] = splitRef(e.from);
    const [tn] = splitRef(e.to);
    if (!adj.has(fn) || !adj.has(tn)) continue;
    if (!parents.has(tn)) parents.set(tn, []);
    parents.get(tn)!.push(fn);
    adj.get(fn)!.add(tn);
    adj.get(tn)!.add(fn);
  }
  const depth = new Map<string, number>();
  const calc = (id: string, stack: Set<string>): number => {
    if (depth.has(id)) return depth.get(id)!;
    if (stack.has(id)) return 0;
    stack.add(id);
    let d = 0;
    for (const p of parents.get(id) ?? []) d = Math.max(d, calc(p, stack) + 1);
    stack.delete(id);
    depth.set(id, d);
    return d;
  };
  const seen = new Set<string>();
  const comps: string[][] = [];
  const loose: string[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    const comp: string[] = [];
    const st = [id];
    seen.add(id);
    while (st.length) {
      const x = st.pop()!;
      comp.push(x);
      for (const y of adj.get(x)!)
        if (!seen.has(y)) {
          seen.add(y);
          st.push(y);
        }
    }
    if (comp.length === 1) loose.push(comp[0]);
    else comps.push(ids.filter((i) => comp.includes(i)));
  }
  const res = { ...g, nodes: g.nodes.map((n) => ({ ...n })) };
  const map = new Map(res.nodes.map((n) => [n.id, n]));
  const MAXW = 1750;
  let x0 = 0;
  let y0 = 0;
  let rowH = 0;
  for (const comp of comps) {
    const cols = new Map<number, string[]>();
    for (const id of comp) {
      const d = calc(id, new Set());
      if (!cols.has(d)) cols.set(d, []);
      cols.get(d)!.push(id);
    }
    const maxD = Math.max(...cols.keys());
    const w = (maxD + 1) * 262;
    let h = 0;
    const local = new Map<string, [number, number]>();
    for (const [d, list] of cols) {
      let y = 0;
      for (const id of list) {
        local.set(id, [d * 262, y]);
        y += estimateHeight(map.get(id)!) + 24;
      }
      h = Math.max(h, y);
    }
    if (x0 > 0 && x0 + w > MAXW) {
      x0 = 0;
      y0 += rowH + 20;
      rowH = 0;
    }
    for (const [id, [lx, ly]] of local) {
      const m = map.get(id)!;
      m.x = x0 + lx;
      m.y = y0 + ly;
    }
    x0 += w + 50;
    rowH = Math.max(rowH, h);
  }
  y0 += rowH + 20;
  let x = 0;
  rowH = 0;
  for (const id of loose) {
    const m = map.get(id)!;
    m.x = x;
    m.y = y0;
    x += 262;
    rowH = Math.max(rowH, estimateHeight(m));
  }
  return res;
}
