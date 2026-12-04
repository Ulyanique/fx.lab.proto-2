import { describe, expect, it } from 'vitest';
import { DEF_LIST, defaultParams } from '../engine/defs';
import { HEAD, W, layoutNode } from './layout';

describe('layoutNode', () => {
  it.each(DEF_LIST)('keeps $type rows and sockets within node bounds', (def) => {
    const node = { id: 'n', type: def.type, x: 0, y: 0, params: defaultParams(def.type) };
    const expanded = layoutNode(node);
    expect(expanded.h).toBe(HEAD + expanded.rows.reduce((sum, row) => sum + row.h, 0));
    for (const sock of Object.values(expanded.sock)) {
      expect(sock.x).toBeGreaterThanOrEqual(0);
      expect(sock.x).toBeLessThanOrEqual(W);
      expect(sock.y).toBeLessThan(expanded.h);
    }
    const collapsed = layoutNode({ ...node, collapsed: true });
    expect(collapsed.h).toBe(HEAD);
    expect(collapsed.rows).toEqual([]);
    expect(Object.keys(collapsed.sock)).toEqual([...(def.in ? ['in'] : []), ...(def.out ? ['out'] : [])]);
  });
});
