import { describe, expect, it } from 'vitest';
import { defaultParams } from './defs';
import { Evaluator } from './evaluator';
import type { GNode } from './types';

const node = (id: string, type: string, params = {}): GNode => ({ id, type, x: 0, y: 0, params: { ...defaultParams(type), ...params } });

describe('Evaluator', () => {
  it('evaluates wired inputs and resets memoization on each frame', () => {
    const ev = new Evaluator();
    ev.setGraph({ version: 1, name: '', nodes: [node('t', 'time'), node('m', 'math', { b: 3 })], links: [{ id: 'l', from: 't', to: 'm', port: 'a' }] });
    ev.frame(2); expect(ev.value('m')).toBe(6);
    ev.frame(4); expect(ev.value('m')).toBe(12);
  });
  it('handles division by zero, non-finite values and cycles', () => {
    const ev = new Evaluator();
    ev.setGraph({ version: 1, name: '', nodes: [node('m', 'math', { op: 'Div', a: 1, b: 0 }), node('v', 'value', { v: Infinity })], links: [] });
    expect(ev.value('m')).toBe(0);
    expect(ev.value('v')).toBe(0);
    ev.setGraph({ version: 1, name: '', nodes: [node('v', 'value')], links: [{ id: 'l', from: 'v', to: 'v', port: 'v' }] });
    expect(ev.value('v')).toBe(0);
  });
});
