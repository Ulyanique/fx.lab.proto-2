import { describe, expect, it } from 'vitest';
import { compileParticles, compileVolume, indexGraph } from './compile';
import { getDef, NODE_DEFS } from './nodes';
import { PRESETS } from './presets';
import type { FxGraph, GraphEdge, GraphNode } from './types';

/** GLSL the compiler should never emit: leaked JS values or object dumps. */
const JUNK = /(undefined|NaN|\[object|\bnull\b)/;

function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
}

function checkGlsl(code: string, label: string) {
  const stripped = stripComments(code);
  const open = (stripped.match(/{/g) ?? []).length;
  const close = (stripped.match(/}/g) ?? []).length;
  expect(open, `${label}: unbalanced braces`).toBe(close);
  expect(stripped, `${label}: leaked JS junk`).not.toMatch(JUNK);
  expect(stripped, `${label}: must not be empty`).toMatch(/\S/);
}

const node = (id: string, type: string, params: Record<string, unknown> = {}): GraphNode => ({ id, type, x: 0, y: 0, params }) as GraphNode;
const edge = (from: string, to: string): GraphEdge => ({ from, to });
const mkGraph = (nodes: GraphNode[], edges: GraphEdge[]): FxGraph => ({
  format: 'fxlab',
  version: 1,
  name: 'test',
  duration: 4,
  loop: true,
  nodes,
  edges,
});

/* ------------------------- per-preset smoke tests ------------------------- */
describe.each(PRESETS.map((p) => [p.id, p] as const))('preset %s', (_id, p) => {
  const g = p.build();

  it('builds a structurally valid graph', () => {
    expect(g.nodes.length).toBeGreaterThan(0);
    const ids = g.nodes.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const n of g.nodes) expect(getDef(n.type), `unknown type ${n.type}`).toBeDefined();
    for (const e of g.edges) {
      const [fn, fp] = e.from.split('.') as [string, string];
      const [tn, tp] = e.to.split('.') as [string, string];
      const from = g.nodes.find((n) => n.id === fn)!;
      const to = g.nodes.find((n) => n.id === tn)!;
      expect(from, e.from).toBeDefined();
      expect(to, e.to).toBeDefined();
      expect(
        getDef(from.type)!.outputs.some((o) => o.id === fp),
        e.from,
      ).toBe(true);
      expect(
        getDef(to.type)!.inputs.some((o) => o.id === tp),
        e.to,
      ).toBe(true);
    }
  });

  it('compiles all volume outputs to GLSL', () => {
    const gi = indexGraph(g);
    const vols = g.nodes.filter((n) => getDef(n.type)?.sink === 'volume');
    for (const v of vols) {
      const prog = compileVolume(gi, v);
      expect(prog.code).toContain('void fieldAll(');
      expect(prog.code).toContain('float fieldDensLod(');
      checkGlsl(prog.code, `volume ${v.id}`);
    }
  });

  it('compiles all particle render chains', () => {
    const gi = indexGraph(g);
    const renders = g.nodes.filter((n) => getDef(n.type)?.sink === 'render');
    for (const r of renders) {
      const pg = compileParticles(gi, r);
      expect(pg, `render ${r.id} has no emitter upstream`).not.toBeNull();
      checkGlsl(pg!.funcs + pg!.emitCode + pg!.simCode, `particles ${r.id}`);
      expect(pg!.simCode).toContain('for (int si');
      expect(pg!.steps).toBeGreaterThanOrEqual(4);
    }
  });
});

/* ------------------- every generator node compiles ------------------- */
describe('every generator node emits GLSL', () => {
  for (const def of NODE_DEFS) {
    if (!def.emit || def.sink || !def.outputs.length) continue;
    it(`${def.type}`, () => {
      const src = node('src', def.type);
      const vol = node('vol', 'volume');
      const edges: GraphEdge[] = [];
      const densOut = def.outputs.find((o) => o.type === 'float');
      const vecOut = def.outputs.find((o) => o.type === 'vec3');
      if (densOut) edges.push(edge(`src.${densOut.id}`, 'vol.density'));
      if (vecOut) edges.push(edge(`src.${vecOut.id}`, 'vol.emission'));
      const g = mkGraph([src, vol], edges);
      const prog = compileVolume(indexGraph(g), vol);
      // the node must actually be emitted into the field function
      expect(prog.code).toContain(`v0_`);
      checkGlsl(prog.code, def.type);
    });
  }
});

/* ------------------------ particle chain details ------------------------ */
describe('compileParticles', () => {
  it('walks the emitter -> modifier chain into one program', () => {
    const em = node('em1', 'emitter', { count: 100 });
    const gr = node('gr1', 'gravity');
    const tb = node('tb1', 'turbulence');
    const dr = node('dr1', 'drag');
    const gd = node('gd1', 'ground', { bounce: 0.5 });
    const rd = node('rd1', 'render', { shape: 'spark' });
    const g = mkGraph(
      [em, gr, tb, dr, gd, rd],
      [
        edge('em1.out', 'gr1.in'),
        edge('gr1.out', 'tb1.in'),
        edge('tb1.out', 'dr1.in'),
        edge('dr1.out', 'gd1.in'),
        edge('gd1.out', 'rd1.in'),
      ],
    );
    const pg = compileParticles(indexGraph(g), rd)!;
    expect(pg.emitter.id).toBe('em1');
    expect(pg.render.id).toBe('rd1');
    expect(pg.simCode).toContain('a +=');
    expect(pg.simCode).toContain('v *= exp(-');
    expect(pg.simCode).toContain('p.y =');
    checkGlsl(pg.funcs + pg.emitCode + pg.simCode, 'chain');
  });

  it('compiles a vec3 field input into a standalone force function', () => {
    const em = node('em1', 'emitter');
    const cw = node('cw1', 'curl');
    const ff = node('ff1', 'fieldforce');
    const rd = node('rd1', 'render');
    const g = mkGraph([em, cw, ff, rd], [edge('cw1.v', 'ff1.field'), edge('em1.out', 'ff1.in'), edge('ff1.out', 'rd1.in')]);
    const pg = compileParticles(indexGraph(g), rd)!;
    expect(pg.funcs).toMatch(/vec3 prt_ff\d+\(vec3 P\)/);
    checkGlsl(pg.funcs + pg.emitCode + pg.simCode, 'fieldforce');
  });

  it('supports continuous emission mode', () => {
    const em = node('em1', 'emitter', { mode: 'continuous' });
    const rd = node('rd1', 'render');
    const g = mkGraph([em, rd], [edge('em1.out', 'rd1.in')]);
    const pg = compileParticles(indexGraph(g), rd)!;
    expect(pg.emitCode).toContain('float per = life;');
  });

  it('returns null without an emitter upstream', () => {
    const rd = node('rd1', 'render');
    const g = mkGraph([rd], []);
    expect(compileParticles(indexGraph(g), rd)).toBeNull();
  });
});
