import { DEFS, isFloatSocket, visibleParams } from '../engine/defs';
import type { GNode, ParamDef, PortType } from '../engine/types';

export const W = 220;
export const HEAD = 26;
export const CAT_COLOR: Record<string, string> = {
  Emitter: '#e5a34c', Modifier: '#78b68b', Render: '#bc85d8', Value: '#6e9bff', Output: '#e3e3e3',
};
export const TYPE_COLOR: Record<PortType, string> = {
  particles: '#e5a34c', layer: '#bc85d8', float: '#6e9bff',
};
export interface Layout {
  h: number;
  rows: { kind: 'port' | 'param'; h: number; p?: ParamDef }[];
  sock: Record<string, { x: number; y: number }>;
}

export function layoutNode(node: GNode): Layout {
  const def = DEFS[node.type];
  const rows: Layout['rows'] = [];
  const sock: Layout['sock'] = {};
  let h = HEAD;
  const portY = node.collapsed ? HEAD / 2 : HEAD + (def.cat === 'Value' ? 17 : 10);
  if (def.in) sock.in = { x: 0, y: portY };
  if (def.out) sock.out = { x: W, y: portY };
  if (!node.collapsed) {
    const portH = def.cat === 'Value' ? 34 : 20;
    rows.push({ kind: 'port', h: portH });
    h += portH;
    for (const p of visibleParams(def, node.params)) {
      const rowH = p.type === 'ramp' ? 64 : 20;
      if (isFloatSocket(p)) sock[p.key] = { x: 0, y: h + rowH / 2 };
      rows.push({ kind: 'param', h: rowH, p });
      h += rowH;
    }
  }
  return { h, rows, sock };
}
