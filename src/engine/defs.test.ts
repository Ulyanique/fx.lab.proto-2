import { describe, expect, it } from 'vitest';
import { canConnect, defaultParams, normalizeGraph } from './defs';
import { PRESETS } from './presets';
import type { GNode, Graph } from './types';

const node = (id: string, type: string): GNode => ({ id, type, x: 0, y: 0, params: defaultParams(type) });
const graph = (): Graph => ({ version: 1, name: 'Test', nodes: [node('e', 'emitter'), node('r', 'render'), node('o', 'output'), node('v', 'value'), node('m', 'math')], links: [] });

describe('normalizeGraph', () => {
  it.each([null, [], {}, { nodes: {}, links: [] }, { nodes: [], links: null }, { version: 2, nodes: [], links: [] }])('rejects a malformed envelope: %j', (value) => {
    expect(() => normalizeGraph(value)).toThrow();
  });
  it.each(Object.entries(PRESETS))('preserves %s topology and is idempotent', (_, preset) => {
    const normalized = normalizeGraph(preset);
    expect(normalized.nodes.map((n) => n.id)).toEqual(preset.nodes.map((n) => n.id));
    expect(normalized.links).toEqual(preset.links);
    expect(normalizeGraph(normalized)).toEqual(normalized);
  });
  it('drops invalid/duplicate nodes, normalizes coordinates, validates params', () => {
    const g = normalizeGraph({ nodes: [null, { id: 'x', type: 'constructor' }, { id: 'x', type: 'unknown' },
      { id: 'bad|id', type: 'value' }, { id: 'e', type: 'emitter', x: Infinity, y: 'bad', params: { rate: -1, max: 1e9, life: 'oops', shape: 'bogus', alien: 1 } },
      { id: 'e', type: 'value' }], links: [] });
    expect(g.nodes).toHaveLength(1);
    expect(g.nodes[0]).toMatchObject({ x: 0, y: 0, params: { rate: 0, max: 40000, life: 2, shape: 'Sphere' } });
    expect(g.nodes[0].params).not.toHaveProperty('alien');
  });
  it('repairs bad colors, booleans and ramps without sharing mutable defaults', () => {
    const g = normalizeGraph({ ...graph(), nodes: [
      { ...node('r', 'render'), params: { ramp: [null, { p: NaN, c: '#ffffff' }] } },
      { ...node('o', 'output'), params: { bgColor: 'bad' } },
      { ...node('m', 'remap'), params: { clamp: 'false' } },
    ] });
    expect(g.nodes[0].params.ramp).toEqual(defaultParams('render').ramp);
    expect(g.nodes[0].params.ramp).not.toBe(defaultParams('render').ramp);
    expect(g.nodes[1].params.bgColor).toBe('#05070b');
    expect(g.nodes[2].params.clamp).toBe(true);
  });
  it('drops dangling, duplicate, type-incompatible, non-socket and cyclic links', () => {
    const g = graph();
    g.links = [
      { id: 'l', from: 'e', to: 'r', port: 'in' },
      { id: 'l', from: 'r', to: 'o', port: 'in' },
      { id: '2', from: 'e', to: 'r', port: 'in' },
      { id: '3', from: 'missing', to: 'o', port: 'in' },
      { id: '4', from: 'v', to: 'r', port: 'in' },
      { id: '5', from: 'v', to: 'e', port: 'max' },
      { id: '6', from: 'v', to: 'm', port: 'a' },
      { id: '7', from: 'm', to: 'v', port: 'v' },
    ];
    const result = normalizeGraph(g);
    expect(result.links).toHaveLength(3);
    expect(new Set(result.links.map((l) => l.id)).size).toBe(3);
  });
  it('allows multiple output layers, but only one link per scalar input', () => {
    const g = graph();
    g.nodes.push(node('light', 'light'), node('v2', 'value'));
    g.links = [
      { id: '1', from: 'r', to: 'o', port: 'in' },
      { id: '2', from: 'light', to: 'o', port: 'in' },
      { id: '3', from: 'v', to: 'm', port: 'a' },
      { id: '4', from: 'v2', to: 'm', port: 'a' },
    ];
    expect(normalizeGraph(g).links.map((l) => l.id)).toEqual(['1', '2', '3']);
  });
});

describe('canConnect', () => {
  it('accepts compatible sockets and rejects invalid endpoints', () => {
    const g = graph();
    expect(canConnect(g, 'e', 'r', 'in')).toBe(true);
    expect(canConnect(g, 'v', 'e', 'rate')).toBe(true);
    expect(canConnect(g, 'o', 'r', 'in')).toBe(false);
    expect(canConnect(g, 'v', 'v', 'v')).toBe(false);
    expect(canConnect(g, 'e', 'r', 'opacity')).toBe(false);
    expect(canConnect(g, 'v', 'e', 'missing')).toBe(false);
  });
});
