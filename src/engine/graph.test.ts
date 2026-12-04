import { describe, expect, it } from 'vitest';
import { autoLayout, emptyGraph, normalizeGraph, portType, structureSig, wouldCycle } from './graphUtil';
import { hexToLinear, SlotTable, splitRef } from './compile';
import { defaultParams } from './nodes';
import type { FxGraph } from './types';

const node = (id: string, type: string, params: Record<string, unknown> = {}) =>
  ({ id, type, x: 0, y: 0, params }) as FxGraph['nodes'][number];

describe('splitRef', () => {
  it('splits on the first dot only', () => {
    expect(splitRef('node1.port')).toEqual(['node1', 'port']);
    expect(splitRef('a.b.c')).toEqual(['a', 'b.c']);
  });
});

describe('hexToLinear', () => {
  it('converts primary colors to linear space', () => {
    expect(hexToLinear('#ff0000')).toEqual([1, 0, 0]);
    expect(hexToLinear('#000000')).toEqual([0, 0, 0]);
  });
  it('expands 3-digit hex and tolerates junk', () => {
    expect(hexToLinear('#fff')).toEqual([1, 1, 1]);
    expect(hexToLinear(undefined as unknown as string)).toEqual([0, 0, 0]);
  });
});

describe('normalizeGraph', () => {
  it('drops unknown node types, duplicate ids and junk params', () => {
    const g = normalizeGraph({
      name: 'T',
      nodes: [node('a', 'math', { op: 'add', junk: 1 }), node('b', 'nope'), node('a', 'time')],
      edges: [],
    });
    expect(g.nodes.map((n) => n.id)).toEqual(['a']);
    expect(g.nodes[0].type).toBe('math');
    expect(g.nodes[0].params.op).toBe('add');
    expect(g.nodes[0].params).not.toHaveProperty('junk');
  });

  it('clamps duration and ignores non-boolean loop', () => {
    const g = normalizeGraph({ duration: -5, loop: 'yes', nodes: [], edges: [] });
    expect(g.duration).toBe(0);
    expect(g.loop).toBe(true);
  });

  it('drops edges with unknown endpoints or incompatible port types', () => {
    const g = normalizeGraph({
      nodes: [node('m', 'math'), node('v', 'volume')],
      edges: [
        { from: 'm.v', to: 'v.density' }, // ok: float -> float
        { from: 'ghost.v', to: 'v.heat' }, // unknown source
        { from: 'v.dens', to: 'm.a' }, // volume has no outputs
        { from: 'm.v', to: 'v.nope' }, // unknown target port
      ],
    });
    expect(g.edges).toEqual([{ from: 'm.v', to: 'v.density' }]);
  });

  it('keeps only the first edge into a single-input port', () => {
    const g = normalizeGraph({
      nodes: [node('t1', 'time'), node('t2', 'time'), node('m', 'math')],
      edges: [
        { from: 't1.t', to: 'm.a' },
        { from: 't2.t', to: 'm.a' },
      ],
    });
    expect(g.edges.length).toBe(1);
    expect(g.edges[0].from).toBe('t1.t');
  });

  it('removes cycles by dropping later edges', () => {
    const g = normalizeGraph({
      nodes: [node('m1', 'math'), node('m2', 'math')],
      edges: [
        { from: 'm1.v', to: 'm2.a' },
        { from: 'm2.v', to: 'm1.a' },
      ],
    });
    expect(g.edges.length).toBe(1);
  });
});

describe('wouldCycle', () => {
  it('detects direct and transitive cycles', () => {
    expect(wouldCycle([], 'a', 'b')).toBe(false);
    expect(wouldCycle([{ source: 'b', target: 'a' }], 'a', 'b')).toBe(true);
    expect(
      wouldCycle(
        [
          { source: 'b', target: 'c' },
          { source: 'c', target: 'a' },
        ],
        'a',
        'b',
      ),
    ).toBe(true);
    expect(wouldCycle([{ source: 'b', target: 'c' }], 'a', 'b')).toBe(false);
  });
});

describe('structureSig', () => {
  const base: FxGraph = {
    ...emptyGraph('sig'),
    nodes: [node('m', 'math', { op: 'add', a: 1, b: 2 }), node('e', 'env')],
    edges: [{ from: 'm.v', to: 'm.a' }],
  };

  it('ignores float param changes (uniform update, no recompile)', () => {
    const changed: FxGraph = { ...base, nodes: [node('m', 'math', { op: 'add', a: 99, b: 2 }), node('e', 'env')] };
    expect(structureSig(changed)).toBe(structureSig(base));
  });

  it('reacts to int/enum/bool param changes', () => {
    const changed: FxGraph = { ...base, nodes: [node('m', 'math', { op: 'multiply', a: 1, b: 2 }), node('e', 'env')] };
    expect(structureSig(changed)).not.toBe(structureSig(base));
  });

  it('reacts to edges but not to env/post/light/shake params', () => {
    const edge: FxGraph = { ...base, edges: [] };
    expect(structureSig(edge)).not.toBe(structureSig(base));
    const envChanged: FxGraph = { ...base, nodes: [node('m', 'math', { op: 'add', a: 1, b: 2 }), node('e', 'env', { sunElevation: 77 })] };
    expect(structureSig(envChanged)).toBe(structureSig(base));
  });
});

describe('SlotTable', () => {
  it('dedupes allocations and assigns sequential slots', () => {
    const t = new SlotTable();
    expect(t.alloc('a', 'n1', () => 0)).toBe(0);
    expect(t.alloc('a', 'n1', () => 1)).toBe(0); // same key -> same slot
    expect(t.alloc('b', 'n2', () => 0)).toBe(1);
    expect(t.count).toBe(2);
  });

  it('formats GLSL vec4 component expressions', () => {
    expect(SlotTable.expr(0)).toBe('u_p[0].x');
    expect(SlotTable.expr(3)).toBe('u_p[0].w');
    expect(SlotTable.expr(4)).toBe('u_p[1].x');
    expect(SlotTable.expr(7)).toBe('u_p[1].w');
  });

  it('packs values into vec4 slots and sanitizes non-finite numbers', () => {
    const t = new SlotTable();
    t.alloc('a', 'n1', (n) => Number(n.params.x));
    t.alloc('b', 'n2', () => Number.NaN);
    t.alloc('c', 'ghost', () => 5); // node missing from map
    expect(t.vec4Count).toBe(1);
    const buf = t.makeBuffer();
    t.fill(buf, new Map([['n1', { id: 'n1', type: 'math', x: 0, y: 0, params: { x: 2.5 } } as FxGraph['nodes'][number]]]));
    expect(Array.from(buf)).toEqual([2.5, 0, 0, 0]);
  });

  it('rounds vec4 count up past slot boundaries', () => {
    const t = new SlotTable();
    for (let i = 0; i < 5; i++) t.alloc('k' + i, 'n', () => 0);
    expect(t.vec4Count).toBe(2);
  });
});

describe('portType / defaultParams', () => {
  it('resolves port types by direction', () => {
    expect(portType('emitter', 'out', 'out')).toBe('particles');
    expect(portType('math', 'v', 'out')).toBe('float');
    expect(portType('math', 'a', 'in')).toBe('float');
    expect(portType('math', 'nope', 'in')).toBeUndefined();
    expect(portType('ghost', 'x', 'in')).toBeUndefined();
  });

  it('fills defaults for params and unconnected value inputs', () => {
    const p = defaultParams('volume');
    expect(p.visible).toBe(true);
    expect(p.steps).toBe(72);
    expect(Array.isArray(p.center)).toBe(true);
    expect(defaultParams('ghost')).toEqual({});
  });
});

describe('autoLayout', () => {
  it('places downstream nodes to the right of their sources', () => {
    const g = normalizeGraph({
      nodes: [node('t', 'time'), node('m', 'math'), node('v', 'volume')],
      edges: [
        { from: 't.t', to: 'm.a' },
        { from: 'm.v', to: 'v.density' },
      ],
    });
    const laid = autoLayout(g);
    const x = new Map(laid.nodes.map((n) => [n.id, n.x]));
    expect(x.get('m')!).toBeGreaterThan(x.get('t')!);
    expect(x.get('v')!).toBeGreaterThan(x.get('m')!);
    for (const n of laid.nodes) expect(Number.isFinite(n.x) && Number.isFinite(n.y)).toBe(true);
  });
});
