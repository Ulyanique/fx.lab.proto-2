import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeChangeset,
  type Node,
  type NodeChangeset,
} from '@xyflow/react';
import type { FxGraph, GraphEdge, GraphNode, ParamValue } from '../engine/types';
import { defaultParams } from '../engine/nodes';
import { autoLayout, compatible, emptyGraph, estimateHeight, newNodeId, portType, wouldCycle } from '../engine/graphUtil';
import NodeView, { EditorCtx, PORT_COLOR } from './NodeView';
import NodeMenu from './NodeMenu';

const nodeTypes = { fx: NodeView };

const HIST_MAX = 80;

const mkEdge = (source: string, sh: string, target: string, th: string, nodes: Node[]): Edge => {
  const sn = nodes.find((n) => n.id === source);
  const t = sn ? portType((sn.data as any).type, sh, 'out') : 'float';
  return {
    id: `${source}.${sh}->${target}.${th}`,
    source,
    sourceHandle: sh,
    target,
    targetHandle: th,
    style: { stroke: PORT_COLOR[t ?? 'float'] },
  };
};

function toRF(g: FxGraph): { nodes: Node[]; edges: Edge[] } {
  const nodes: Node[] = g.nodes.map((n) => ({
    id: n.id,
    type: 'fx',
    position: { x: n.x, y: n.y },
    data: { type: n.type, params: n.params },
    dragHandle: '.head',
  }));
  const edges: Edge[] = g.edges.map((e) => {
    const i = e.from.indexOf('.');
    const j = e.to.indexOf('.');
    return mkEdge(e.from.slice(0, i), e.from.slice(i + 1), e.to.slice(0, j), e.to.slice(j + 1), nodes);
  });
  return { nodes, edges };
}

const toFxNodes = (nodes: Node[]): GraphNode[] =>
  nodes.map((n) => ({
    id: n.id,
    type: (n.data as any).type,
    x: Math.round(n.position.x),
    y: Math.round(n.position.y),
    params: (n.data as any).params,
  }));
const toFxEdges = (edges: Edge[]): GraphEdge[] =>
  edges.map((e) => ({ from: `${e.source}.${e.sourceHandle}`, to: `${e.target}.${e.targetHandle}` }));

function Inner({ initial, onChange }: { initial: FxGraph; onChange: (nodes: GraphNode[], edges: GraphEdge[]) => void }) {
  const init = useMemo(() => toRF(initial), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(init.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(init.edges);
  const rf = useReactFlow();
  const wrap = useRef<HTMLDivElement>(null);
  const mouse = useRef({ x: 300, y: 200 });
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  useEffect(() => {
    nodesRef.current = nodes;
    edgesRef.current = edges;
  });
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);

  /* ------------------------------ undo / redo ------------------------------ */
  interface HistStep {
    s: string;
    label: string;
  }
  const hist = useRef<{ stack: HistStep[]; idx: number }>({
    stack: [{ s: JSON.stringify({ n: toFxNodes(init.nodes), e: toFxEdges(init.edges) }), label: 'initial' }],
    idx: 0,
  });
  const [histUi, setHistUi] = useState<{ canUndo: boolean; canRedo: boolean; steps: HistStep[]; idx: number }>({
    canUndo: false,
    canRedo: false,
    steps: [],
    idx: 0,
  });
  const [histOpen, setHistOpen] = useState(false);
  const histwrapRef = useRef<HTMLDivElement>(null);
  const paramSnap = useRef<string | null>(null);
  const paramTimer = useRef(0);

  const serialize = useCallback(() => JSON.stringify({ n: toFxNodes(nodesRef.current), e: toFxEdges(edgesRef.current) }), []);
  const syncHistUi = useCallback(() => {
    const h = hist.current;
    setHistUi({ canUndo: h.idx > 0, canRedo: h.idx < h.stack.length - 1, steps: h.stack, idx: h.idx });
  }, []);
  /** Push a snapshot of the graph state (defaults to the current one) with an action label. */
  const pushHist = useCallback(
    (snap: string | undefined, label: string) => {
      const h = hist.current;
      const s = snap ?? serialize();
      if (h.stack[h.idx]?.s === s) return;
      h.stack = [...h.stack.slice(0, h.idx + 1), { s, label }].slice(-HIST_MAX);
      h.idx = h.stack.length - 1;
      syncHistUi();
    },
    [serialize, syncHistUi],
  );
  /** Drop a pending debounced param snapshot — a discrete action snapshots the live state itself. */
  const cancelParamSnap = useCallback(() => {
    window.clearTimeout(paramTimer.current);
    paramTimer.current = 0;
    paramSnap.current = null;
  }, []);
  const applyHist = useCallback(
    (snap: string) => {
      const g = JSON.parse(snap) as { n: GraphNode[]; e: GraphEdge[] };
      const restored = toRF({ ...emptyGraph(), nodes: g.n, edges: g.e });
      setNodes(restored.nodes);
      setEdges(restored.edges);
    },
    [setNodes, setEdges],
  );
  const undo = useCallback(() => {
    const h = hist.current;
    const cur = serialize();
    if (h.stack[h.idx].s !== cur) {
      // live state diverged (e.g. mid-burst edits): commit it, then step back
      h.stack = [...h.stack.slice(0, h.idx + 1), { s: cur, label: 'edit' }].slice(-HIST_MAX);
      h.idx = h.stack.length - 1;
    }
    if (h.idx <= 0) {
      syncHistUi();
      return;
    }
    h.idx -= 1;
    applyHist(h.stack[h.idx].s);
    syncHistUi();
  }, [applyHist, serialize, syncHistUi]);
  const redo = useCallback(() => {
    const h = hist.current;
    const cur = serialize();
    if (h.stack[h.idx].s !== cur) {
      // diverged: treat the live state as a fresh branch (redo tail is dropped)
      h.stack = [...h.stack.slice(0, h.idx + 1), { s: cur, label: 'edit' }].slice(-HIST_MAX);
      h.idx = h.stack.length - 1;
    } else if (h.idx < h.stack.length - 1) {
      h.idx += 1;
      applyHist(h.stack[h.idx].s);
    }
    syncHistUi();
  }, [applyHist, serialize, syncHistUi]);
  /** Jump to an arbitrary history step (multi-step undo/redo from the dropdown). */
  const jumpTo = useCallback(
    (i: number) => {
      const h = hist.current;
      if (i < 0 || i >= h.stack.length) return;
      const cur = serialize();
      if (h.stack[h.idx].s !== cur) h.stack[h.idx] = { ...h.stack[h.idx], s: cur };
      h.idx = i;
      applyHist(h.stack[i].s);
      syncHistUi();
      setHistOpen(false);
    },
    [applyHist, serialize, syncHistUi],
  );

  const handleNodesChange = useCallback(
    (changes: NodeChangeset<Node>) => {
      if (changes.getByType('remove').length) {
        cancelParamSnap();
        pushHist(undefined, 'delete');
      }
      onNodesChange(changes);
    },
    [onNodesChange, pushHist, cancelParamSnap],
  );

  const handleEdgesChange = useCallback(
    (changes: EdgeChangeset<Edge>) => {
      if (changes.getByType('remove').length) {
        cancelParamSnap();
        pushHist(undefined, 'delete link');
      }
      onEdgesChange(changes);
    },
    [onEdgesChange, pushHist, cancelParamSnap],
  );

  const connected = useMemo(() => new Set(edges.map((e) => `${e.target}.${e.targetHandle}`)), [edges]);
  const setParam = useCallback(
    (id: string, key: string, v: ParamValue) => {
      // snapshot once per editing burst (debounced), so slider drags collapse into one undo step
      if (paramTimer.current === 0) paramSnap.current = serialize();
      window.clearTimeout(paramTimer.current);
      paramTimer.current = window.setTimeout(() => {
        paramTimer.current = 0;
        if (paramSnap.current) pushHist(paramSnap.current, 'edit params');
        paramSnap.current = null;
      }, 600);
      setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, data: { ...n.data, params: { ...(n.data as any).params, [key]: v } } } : n)));
    },
    [setNodes, serialize, pushHist],
  );
  const ctx = useMemo(() => ({ setParam, connected }), [setParam, connected]);

  useEffect(() => {
    onChange(toFxNodes(nodes), toFxEdges(edges));
  }, [nodes, edges]); // eslint-disable-line react-hooks/exhaustive-deps

  const onConnect = useCallback(
    (c: Connection) => {
      if (!c.source || !c.target || !c.sourceHandle || !c.targetHandle) return;
      cancelParamSnap();
      pushHist(undefined, 'connect');
      setEdges((es) => [
        ...es.filter((e) => !(e.target === c.target && e.targetHandle === c.targetHandle)),
        mkEdge(c.source, c.sourceHandle!, c.target, c.targetHandle!, nodesRef.current),
      ]);
    },
    [setEdges, pushHist, cancelParamSnap],
  );

  const isValid = useCallback((c: Connection | Edge) => {
    const sn = nodesRef.current.find((n) => n.id === c.source);
    const tn = nodesRef.current.find((n) => n.id === c.target);
    if (!sn || !tn || !c.sourceHandle || !c.targetHandle) return false;
    if (!compatible(portType((sn.data as any).type, c.sourceHandle, 'out'), portType((tn.data as any).type, c.targetHandle, 'in')))
      return false;
    return !wouldCycle(
      edgesRef.current.map((e) => ({ source: e.source, target: e.target })),
      c.source,
      c.target,
    );
  }, []);

  const addNode = useCallback(
    (type: string, sx: number, sy: number) => {
      const pos = rf.screenToFlowPosition({ x: sx, y: sy });
      cancelParamSnap();
      pushHist(undefined, `add ${type}`);
      setNodes((ns) => {
        const id = newNodeId(
          ns.map((n) => n.id),
          type,
        );
        return [
          ...ns.map((n) => ({ ...n, selected: false })),
          {
            id,
            type: 'fx',
            position: { x: Math.round(pos.x - 100), y: Math.round(pos.y - 10) },
            data: { type, params: defaultParams(type) },
            selected: true,
            dragHandle: '.head',
          } as Node,
        ];
      });
      setMenu(null);
    },
    [rf, setNodes, pushHist, cancelParamSnap],
  );

  const duplicate = useCallback(() => {
    const sel = nodesRef.current.filter((n) => n.selected);
    if (!sel.length) return;
    cancelParamSnap();
    pushHist(undefined, 'duplicate');
    const all = new Set(nodesRef.current.map((n) => n.id));
    const map = new Map<string, string>();
    const fresh = sel.map((n) => {
      const type = (n.data as any).type as string;
      const id = newNodeId(all, type);
      all.add(id);
      map.set(n.id, id);
      return {
        ...n,
        id,
        selected: true,
        position: { x: n.position.x + 30, y: n.position.y + 30 },
        data: { type, params: JSON.parse(JSON.stringify((n.data as any).params)) },
      } as Node;
    });
    const fe = edgesRef.current
      .filter((e) => map.has(e.source) && map.has(e.target))
      .map((e) => ({
        ...e,
        id: `${map.get(e.source)}.${e.sourceHandle}->${map.get(e.target)}.${e.targetHandle}`,
        source: map.get(e.source)!,
        target: map.get(e.target)!,
      }));
    setNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), ...fresh]);
    setEdges((es) => [...es, ...fe]);
  }, [setNodes, setEdges, pushHist, cancelParamSnap]);

  const layout = useCallback(() => {
    cancelParamSnap();
    pushHist(undefined, 'layout');
    const g = autoLayout({ ...emptyGraph(), nodes: toFxNodes(nodesRef.current), edges: toFxEdges(edgesRef.current) });
    const pos = new Map(g.nodes.map((n) => [n.id, n]));
    setNodes((ns) => ns.map((n) => ({ ...n, position: { x: pos.get(n.id)?.x ?? n.position.x, y: pos.get(n.id)?.y ?? n.position.y } })));
    setTimeout(() => rf.fitView({ padding: 0.12, duration: 300 }), 60);
  }, [rf, setNodes, pushHist, cancelParamSnap]);

  useEffect(() => {
    const t = setTimeout(() => {
      const el = wrap.current;
      const ns = nodesRef.current;
      if (!el || !ns.length) return;
      let minX = 1e9,
        minY = 1e9,
        maxX = -1e9,
        maxY = -1e9;
      for (const n of ns) {
        const h = estimateHeight({ type: (n.data as any).type } as any);
        minX = Math.min(minX, n.position.x);
        minY = Math.min(minY, n.position.y);
        maxX = Math.max(maxX, n.position.x + 232);
        maxY = Math.max(maxY, n.position.y + h);
      }
      const z = Math.min(1, Math.max(0.55, Math.min((el.clientWidth - 60) / (maxX - minX), (el.clientHeight - 90) / (maxY - minY))));
      rf.setViewport({ x: 30 - minX * z, y: 56 - minY * z, zoom: z });
    }, 80);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      if (!wrap.current?.matches(':hover')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if (e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setMenu({ x: mouse.current.x, y: mouse.current.y });
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        duplicate();
      } else if (!e.ctrlKey && !e.metaKey && !e.shiftKey && e.key.toLowerCase() === 'f') {
        rf.fitView({ padding: 0.12, duration: 250 });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [duplicate, rf, undo, redo]);

  useEffect(() => {
    if (!histOpen) return;
    const away = (e: MouseEvent) => {
      if (e.target instanceof Element && !histwrapRef.current?.contains(e.target)) setHistOpen(false);
    };
    document.addEventListener('mousedown', away, true);
    return () => document.removeEventListener('mousedown', away, true);
  }, [histOpen]);

  return (
    <EditorCtx.Provider value={ctx}>
      <div
        ref={wrap}
        style={{ position: 'absolute', inset: 0 }}
        onMouseMove={(e) => (mouse.current = { x: e.clientX, y: e.clientY })}
        onDoubleClick={(e) => {
          if ((e.target as HTMLElement).classList?.contains('react-flow__pane')) setMenu({ x: e.clientX, y: e.clientY });
        }}
      >
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={handleNodesChange}
          onEdgesChange={handleEdgesChange}
          onConnect={onConnect}
          onNodeDragStart={() => {
            cancelParamSnap();
            pushHist(undefined, 'move');
          }}
          isValidConnection={isValid}
          minZoom={0.1}
          maxZoom={1.8}
          deleteKeyCode={['Backspace', 'Delete']}
          zoomOnDoubleClick={false}
          proOptions={{ hideAttribution: true }}
          snapToGrid
          snapGrid={[10, 10]}
          onPaneContextMenu={(e) => {
            e.preventDefault();
            setMenu({ x: (e as any).clientX, y: (e as any).clientY });
          }}
          onPaneClick={() => setMenu(null)}
        >
          <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#1b1b21" />
          <MiniMap pannable zoomable nodeColor="#33333c" maskColor="rgba(0,0,0,0.62)" style={{ width: 120, height: 80 }} />
          <Panel position="top-left">
            <div className="gtools">
              <button className="btn" onClick={() => setMenu({ x: 24, y: (wrap.current?.getBoundingClientRect().top ?? 100) + 50 })}>
                + node
              </button>
              <div className="histwrap" ref={histwrapRef}>
                <button
                  className="btn"
                  disabled={!histUi.canUndo}
                  style={{ opacity: histUi.canUndo ? 1 : 0.35 }}
                  title="Ctrl+Z"
                  onClick={undo}
                >
                  undo
                </button>
                <button
                  className="btn histbtn"
                  disabled={!histUi.steps.length}
                  style={{ opacity: histUi.steps.length ? 1 : 0.35 }}
                  title="history"
                  onClick={() => setHistOpen((v) => !v)}
                >
                  ▾
                </button>
                {histOpen && (
                  <div className="histpop">
                    {histUi.steps.map((st, i) => (
                      <button key={i} className={'hit' + (i === histUi.idx ? ' cur' : '')} onClick={() => jumpTo(i)}>
                        <span className="hi">{histUi.steps.length - 1 - i}</span>
                        {st.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button
                className="btn"
                disabled={!histUi.canRedo}
                style={{ opacity: histUi.canRedo ? 1 : 0.35 }}
                title="Ctrl+Shift+Z"
                onClick={redo}
              >
                redo
              </button>
              <button className="btn" onClick={layout}>
                layout
              </button>
              <button className="btn" onClick={() => rf.fitView({ padding: 0.12, duration: 250 })}>
                fit
              </button>
            </div>
          </Panel>
        </ReactFlow>
        <div className="ghint">SHIFT+A add · DBL-CLICK add · DEL remove · CTRL+D duplicate · CTRL+Z undo · F fit</div>
        {menu && <NodeMenu x={menu.x} y={menu.y} onPick={(t) => addNode(t, menu.x, menu.y)} onClose={() => setMenu(null)} />}
      </div>
    </EditorCtx.Provider>
  );
}

export default function GraphEditor(props: { initial: FxGraph; onChange: (nodes: GraphNode[], edges: GraphEdge[]) => void }) {
  return (
    <ReactFlowProvider>
      <Inner {...props} />
    </ReactFlowProvider>
  );
}
