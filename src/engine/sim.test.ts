import { describe, expect, it } from 'vitest';
import { defaultParams } from './defs';
import { Evaluator } from './evaluator';
import { ParticleSystem } from './sim';

function setup() {
  const ev = new Evaluator();
  ev.setGraph({ version: 1, name: 'Test', nodes: [{ id: 'e', type: 'emitter', x: 0, y: 0,
    params: { ...defaultParams('emitter'), rate: 100, burst: 20, life: 0.1 } }], links: [] });
  return { ev, chain: [{ id: 'e', type: 'emitter' }] };
}

describe('ParticleSystem', () => {
  it('honors capacity and keeps active particle data finite', () => {
    const { ev, chain } = setup();
    const sys = new ParticleSystem(8, 42);
    for (let i = 0; i < 60; i++) {
      ev.frame(i / 60); sys.step(1 / 60, chain, ev);
      expect(sys.n).toBeLessThanOrEqual(8);
      expect(sys.n).toBeGreaterThanOrEqual(0);
      expect([...sys.pos, ...sys.vel, ...sys.data, ...sys.temp].every(Number.isFinite)).toBe(true);
    }
  });
  it('reproduces the same particles after restart with the same seed', () => {
    const { ev, chain } = setup();
    const sys = new ParticleSystem(100, 42);
    sys.step(1 / 60, chain, ev);
    const positions = sys.pos.slice(0, sys.n * 3);
    const count = sys.n;
    sys.reset();
    expect(sys.n).toBe(0);
    expect(sys.time).toBe(0);
    sys.step(1 / 60, chain, ev);
    expect(sys.n).toBe(count);
    expect(sys.pos.slice(0, count * 3)).toEqual(positions);
  });
});
