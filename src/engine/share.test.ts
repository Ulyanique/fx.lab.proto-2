import { describe, expect, it } from 'vitest';
import { base64urlDecode, base64urlEncode, decodeFxShare, encodeFxShare } from './share';
import type { FxGraph } from './types';

const graph: FxGraph = {
  format: 'fxlab',
  version: 1,
  name: 'Shared effect — «тест» 🔥',
  duration: 6,
  loop: true,
  camera: { pos: [7, 3.6, 10], target: [0, 2.4, 0], fov: 34 },
  nodes: [
    { id: 'time1', type: 'time', x: 0, y: 0, params: {} },
    {
      id: 'vol1',
      type: 'volume',
      x: 260,
      y: 0,
      params: {
        center: [0, 4.5, 0],
        ramp: [
          [0, '#000000'],
          [1, '#ffffff'],
        ],
      },
    },
  ],
  edges: [{ from: 'time1.age', to: 'vol1.heat' }],
};

describe('base64url', () => {
  it('roundtrips bytes without + / = characters', () => {
    const bytes = new Uint8Array(4096).map((_, i) => (i * 31 + 7) & 255);
    const enc = base64urlEncode(bytes);
    expect(enc).not.toMatch(/[+/=]/);
    expect([...base64urlDecode(enc)]).toEqual([...bytes]);
  });

  it('handles large payloads (100k bytes) without stack overflows', () => {
    const bytes = new Uint8Array(100_000).map((_, i) => (i * 131) & 255);
    expect([...base64urlDecode(base64urlEncode(bytes))]).toEqual([...bytes]);
  });

  it('throws on non-base64 input', () => {
    expect(() => base64urlDecode('!!!')).toThrow();
  });
});

describe('encodeFxShare / decodeFxShare', () => {
  it('roundtrips a graph including unicode names and nested params', async () => {
    const payload = await encodeFxShare(graph);
    expect(payload).toMatch(/^[zr]/);
    const decoded = await decodeFxShare(payload);
    expect(decoded).toEqual(graph);
  });

  it('roundtrips through the raw (uncompressed) tag', async () => {
    const payload = 'r' + base64urlEncode(new TextEncoder().encode(JSON.stringify(graph)));
    const decoded = await decodeFxShare(payload);
    expect(decoded).toEqual(graph);
  });

  it('returns null for malformed payloads', async () => {
    expect(await decodeFxShare('')).toBeNull();
    expect(await decodeFxShare('zzz')).toBeNull(); // tag ok, garbage data
    expect(await decodeFxShare('qAAAA')).toBeNull(); // unknown tag
  });

  it('produces payloads that survive in a URL fragment (no reserved chars)', async () => {
    const payload = await encodeFxShare(graph);
    expect(encodeURIComponent(payload)).toBe(payload);
  });
});
