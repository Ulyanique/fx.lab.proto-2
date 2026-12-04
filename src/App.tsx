import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ErrorBoundary from './ui/ErrorBoundary';
import GraphEditor from './ui/GraphEditor';
import Viewport from './ui/Viewport';
import { PRESETS } from './engine/presets';
import { normalizeGraph } from './engine/graphUtil';
import { decodeFxShare, encodeFxShare } from './engine/share';
import type { FxEngine, RecordingState } from './engine/engine';
import type { FxGraph, GraphEdge, GraphNode } from './engine/types';

const LS_CUR = 'fxlab.current';
const LS_SAVED = 'fxlab.saved';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function fmtJson(g: FxGraph): string {
  return JSON.stringify(g, null, 1).replace(/\[\s*([^[\]{}]*?)\s*\]/g, (_m, inner: string) => '[' + inner.replace(/\s*\n\s*/g, ' ') + ']');
}

function readSaved(): FxGraph[] {
  try {
    const arr = JSON.parse(localStorage.getItem(LS_SAVED) || '[]');
    return Array.isArray(arr) ? arr.map((g) => normalizeGraph(g)) : [];
  } catch {
    return [];
  }
}

function loadInitial(): { g: FxGraph; active: string | null } {
  const q = new URLSearchParams(location.search);
  const id = q.get('fx');
  if (id) {
    const p = PRESETS.find((x) => x.id === id);
    if (p) return { g: p.build(), active: p.id };
  }
  try {
    const raw = localStorage.getItem(LS_CUR);
    if (raw) {
      const g = normalizeGraph(JSON.parse(raw));
      if (g.nodes.length) return { g, active: null };
    }
  } catch {
    /* ignore */
  }
  return { g: PRESETS[0].build(), active: PRESETS[0].id };
}

function blankGraph(): FxGraph {
  return normalizeGraph({
    name: 'Untitled',
    duration: 6,
    loop: true,
    camera: { pos: [7, 3.6, 10], target: [0, 2.4, 0], fov: 34 },
    nodes: [
      { id: 'volume1', type: 'volume', x: 0, y: 0, params: { center: [0, 3, 0], size: [8, 8, 8], steps: 64 } },
      { id: 'env1', type: 'env', x: 260, y: 0, params: {} },
      { id: 'post1', type: 'post', x: 520, y: 0, params: {} },
    ],
    edges: [],
  });
}

export default function App() {
  const qs = useMemo(() => new URLSearchParams(location.search), []);
  const first = useMemo(() => loadInitial(), []);
  const [initial, setInitial] = useState<FxGraph>(first.g);
  const [loadId, setLoadId] = useState(0);
  const [active, setActive] = useState<string | null>(first.active);
  const [meta, setMeta] = useState({ name: first.g.name, duration: first.g.duration, loop: first.g.loop });
  const [parts, setParts] = useState<{ nodes: GraphNode[]; edges: GraphEdge[] }>({ nodes: first.g.nodes, edges: first.g.edges });
  const [quality, setQuality] = useState(Number(qs.get('q') ?? 0.6));
  const [showGraph, setShowGraph] = useState(true);
  const [showLib, setShowLib] = useState(qs.get('lib') !== '0');
  const [dir, setDir] = useState<'col' | 'row'>(qs.get('dir') === 'row' ? 'row' : 'col');
  const [split, setSplit] = useState(Number(qs.get('split') ?? 0.56));
  const [jsonOpen, setJsonOpen] = useState(false);
  const [jsonText, setJsonText] = useState('');
  const [jsonDirty, setJsonDirty] = useState(false);
  const [jsonErr, setJsonErr] = useState('');
  const [saved, setSaved] = useState<FxGraph[]>(() => readSaved());
  const [toast, setToast] = useState('');
  const [rec, setRec] = useState<RecordingState>({ recording: false, ms: 0 });
  const engRef = useRef<FxEngine | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const splitRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const fx = useMemo<FxGraph>(
    () => ({
      format: 'fxlab',
      version: 1,
      name: meta.name,
      duration: meta.duration,
      loop: meta.loop,
      nodes: parts.nodes,
      edges: parts.edges,
    }),
    [meta, parts],
  );
  const withCam = useCallback((g: FxGraph): FxGraph => ({ ...g, camera: engRef.current?.getCamera() ?? g.camera }), []);
  const notify = useCallback((m: string) => {
    setToast(m);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 1500);
  }, []);

  const download = (name: string, href: string) => {
    const a = document.createElement('a');
    a.href = href;
    a.download = name;
    a.click();
  };

  // the recording finished callback reads the graph name without re-binding to the engine
  const nameRef = useRef(meta.name);
  useEffect(() => {
    nameRef.current = meta.name;
  }, [meta.name]);
  const onRec = useCallback(
    (s: RecordingState) => {
      setRec(s);
      if (s.blob) {
        const base = nameRef.current.replace(/\s+/g, '_').toLowerCase() || 'fxlab';
        const url = URL.createObjectURL(s.blob);
        download(`${base}.webm`, url);
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        notify('rendered webm');
      }
    },
    [notify],
  );

  const onEngine = useCallback(
    (e: FxEngine) => {
      engRef.current = e;
      e.onRecording = onRec;
      if (first.g.camera) e.setCamera(first.g.camera);
      const t = qs.get('t');
      if (t) {
        e.seek(Number(t));
        e.setPlaying(false);
      }
    },
    [first, qs, onRec],
  );

  const onGraphChange = useCallback((nodes: GraphNode[], edges: GraphEdge[]) => setParts({ nodes, edges }), []);

  const load = useCallback((g: FxGraph, act: string | null) => {
    setInitial(g);
    setLoadId((i) => i + 1);
    setMeta({ name: g.name, duration: g.duration, loop: g.loop });
    setParts({ nodes: g.nodes, edges: g.edges });
    setActive(act);
    setJsonDirty(false);
    setJsonErr('');
    const e = engRef.current;
    if (e) {
      if (g.camera) e.setCamera(g.camera);
      e.restart();
    }
  }, []);

  // open a shared graph from the URL hash (#fx=…) — on load and whenever the hash changes
  const loadHash = useCallback(
    (quiet: boolean) => {
      const m = /#fx=([A-Za-z0-9_-]+)/.exec(location.hash);
      if (!m) return;
      decodeFxShare(m[1])
        .then((raw) => {
          const g = normalizeGraph(raw);
          if (!g.nodes.length) throw new Error('empty');
          load(g, null);
          if (!quiet) notify('loaded shared graph');
        })
        .catch(() => notify('bad share link'));
    },
    [load, notify],
  );
  useEffect(() => {
    loadHash(false);
    const onHash = () => loadHash(false);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [loadHash]);

  // autosave
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        localStorage.setItem(LS_CUR, JSON.stringify(withCam(fx)));
      } catch {
        /* ignore */
      }
    }, 700);
    return () => clearTimeout(t);
  }, [fx, withCam]);

  // json panel sync — keeps the editable draft in step with the graph until the user edits it
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (jsonOpen && !jsonDirty) setJsonText(fmtJson(withCam(fx)));
  }, [fx, jsonOpen, jsonDirty, withCam]);

  // hotkeys
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const eng = engRef.current;
      if (e.code === 'Space' && eng) {
        e.preventDefault();
        eng.setPlaying(!eng.playing);
      } else if (e.key.toLowerCase() === 'r' && !e.shiftKey && eng) {
        eng.restart();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        setShowGraph((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const save = () => {
    const g = withCam(fx);
    const list = [...saved.filter((s) => s.name !== g.name), g];
    try {
      localStorage.setItem(LS_SAVED, JSON.stringify(list));
      setSaved(list);
      setActive('saved:' + g.name);
      notify('saved to library');
    } catch {
      notify('storage full');
    }
  };
  const exportJson = () => {
    const blob = new Blob([fmtJson(withCam(fx))], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    download(`${fx.name.replace(/\s+/g, '_').toLowerCase()}.fx.json`, url);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  const share = useCallback(async () => {
    const payload = await encodeFxShare(withCam(fx));
    history.replaceState(null, '', `#fx=${payload}`);
    const url = location.href;
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      notify('share link copied');
    } else {
      notify('share link in address bar');
    }
  }, [withCam, fx, notify]);

  // drag & drop: .fx.json files and share links onto the window
  const [dragOver, setDragOver] = useState(false);
  const onDropFile = useCallback(
    (e: DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const f = e.dataTransfer?.files?.[0];
      if (f) {
        if (!/\.json$/i.test(f.name) && f.type !== 'application/json') {
          notify('drop a .fx.json file');
          return;
        }
        f.text()
          .then((t) => {
            const g = normalizeGraph(JSON.parse(t));
            if (!g.nodes.length) throw new Error('empty');
            load(g, null);
            notify('loaded ' + g.name);
          })
          .catch(() => notify('invalid json'));
        return;
      }
      const text = e.dataTransfer?.getData('text/plain') ?? '';
      const m = /#fx=([A-Za-z0-9_-]+)/.exec(text);
      if (!m) return;
      decodeFxShare(m[1])
        .then((raw) => {
          const g = normalizeGraph(raw);
          if (!g.nodes.length) throw new Error('empty');
          load(g, null);
          notify('loaded shared graph');
        })
        .catch(() => notify('bad share link'));
    },
    [load, notify],
  );
  useEffect(() => {
    const over = (e: DragEvent) => {
      const types = e.dataTransfer ? Array.from(e.dataTransfer.types) : [];
      if (types.includes('Files') || types.includes('text/plain') || types.includes('text/uri-list')) {
        e.preventDefault();
        setDragOver(true);
      }
    };
    const leave = (e: DragEvent) => {
      if (!e.relatedTarget) setDragOver(false);
    };
    const drop = (e: DragEvent) => {
      if (e.defaultPrevented) return;
      void onDropFile(e);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, [onDropFile]);

  const openFile = (f: File) => {
    f.text().then((t) => {
      try {
        const g = normalizeGraph(JSON.parse(t));
        if (!g.nodes.length) throw new Error('empty');
        load(g, null);
        notify('loaded ' + g.name);
      } catch {
        notify('invalid json');
      }
    });
  };
  const applyJson = () => {
    try {
      const g = normalizeGraph(JSON.parse(jsonText));
      load(g, null);
      setJsonDirty(false);
      setJsonErr('');
    } catch (e: any) {
      setJsonErr(String(e?.message ?? e));
    }
  };

  const dividerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    const move = (ev: PointerEvent) => {
      const r = splitRef.current!.getBoundingClientRect();
      const f = dir === 'col' ? (ev.clientY - r.top) / r.height : (ev.clientX - r.left) / r.width;
      setSplit(clamp(f, 0.15, 0.85));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const tools = (
    <>
      <button
        className={'btn rec' + (rec.recording ? ' on' : '')}
        title={fx.duration > 0 ? 'record one loop to webm' : 'record to webm — click again to stop'}
        onClick={() => {
          const e = engRef.current;
          if (!e) return;
          if (e.recording) e.stopRecording();
          else if (!e.startRecording(fx.duration > 0 ? fx.duration : 0)) notify('recording unsupported in this browser');
        }}
      >
        {rec.recording ? `● ${(rec.ms / 1000).toFixed(1)}s` : 'rec'}
      </button>
      <button className="btn" onClick={() => engRef.current && download(`${fx.name.replace(/\s+/g, '_')}.png`, engRef.current.snapshot())}>
        png
      </button>
      <button className={'btn ' + (jsonOpen ? 'on' : '')} onClick={() => setJsonOpen((v) => !v)}>
        json
      </button>
    </>
  );

  return (
    <div className="app">
      <div className="topbar">
        <div className="brand">
          <i />
          FXLAB
        </div>
        <input
          className="nameinput"
          value={meta.name}
          spellCheck={false}
          onChange={(e) => setMeta((m) => ({ ...m, name: e.target.value }))}
        />
        <div className="sep" />
        <button className="btn" onClick={() => load(blankGraph(), null)}>
          new
        </button>
        <button className="btn" onClick={() => fileRef.current?.click()}>
          open
        </button>
        <button className="btn" onClick={save}>
          save
        </button>
        <button className="btn" onClick={exportJson}>
          export
        </button>
        <button className="btn" title="copy a URL with the graph compressed into the hash" onClick={() => void share()}>
          share
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) openFile(f);
            e.target.value = '';
          }}
        />
        <div className="spacer" />
        <span style={{ color: 'var(--dim)', letterSpacing: '0.12em', fontSize: 10, textTransform: 'uppercase', marginRight: 6 }}>
          render
        </span>
        <select
          className="btn"
          style={{ background: 'transparent' }}
          value={quality}
          onChange={(e) => setQuality(parseFloat(e.target.value))}
        >
          {[0.4, 0.6, 0.8, 1].map((q) => (
            <option key={q} value={q} style={{ background: '#101014' }}>
              {Math.round(q * 100)}%
            </option>
          ))}
        </select>
        <div className="sep" />
        <button className={'btn ' + (showLib ? 'on' : '')} onClick={() => setShowLib((v) => !v)}>
          library
        </button>
        <button className={'btn ' + (showGraph ? 'on' : '')} title="Tab" onClick={() => setShowGraph((v) => !v)}>
          graph
        </button>
        <button className="btn" title="swap layout" onClick={() => setDir((d) => (d === 'col' ? 'row' : 'col'))}>
          {dir === 'col' ? '▤' : '▥'}
        </button>
      </div>

      <div className="main-wrap">
        {showLib && (
          <div className="lib">
            <h4>Library</h4>
            {PRESETS.map((p) => (
              <button key={p.id} className={'lib-item' + (active === p.id ? ' act' : '')} onClick={() => load(p.build(), p.id)}>
                {p.name}
                <small>{p.tag}</small>
              </button>
            ))}
            <h4>
              Saved <span>{saved.length}</span>
            </h4>
            {saved.length === 0 && <div style={{ padding: '2px 12px', color: 'var(--dim)' }}>—</div>}
            {saved.map((s) => (
              <button
                key={s.name}
                className={'lib-item' + (active === 'saved:' + s.name ? ' act' : '')}
                onClick={() => load(normalizeGraph(s), 'saved:' + s.name)}
              >
                {s.name}
                <small>{s.nodes.length} nodes</small>
                <span
                  className="del"
                  onClick={(e) => {
                    e.stopPropagation();
                    const list = saved.filter((x) => x.name !== s.name);
                    localStorage.setItem(LS_SAVED, JSON.stringify(list));
                    setSaved(list);
                  }}
                >
                  ×
                </span>
              </button>
            ))}
            <div className="lib-foot">
              <kbd>space</kbd> play / pause
              <br />
              <kbd>r</kbd> restart · <kbd>tab</kbd> graph
              <br />
              <kbd>shift+a</kbd> add node
              <br />
              drag: orbit · wheel: zoom · rmb: pan
            </div>
          </div>
        )}

        <div className="split" ref={splitRef} style={{ flexDirection: dir === 'col' ? 'column' : 'row' }}>
          <div className="pane" style={{ flex: showGraph ? `0 0 ${split * 100}%` : '1 1 auto' }}>
            <ErrorBoundary label="viewport">
              <Viewport
                fx={fx}
                quality={quality}
                onEngine={onEngine}
                tools={tools}
                onDuration={(d) => setMeta((m) => ({ ...m, duration: d }))}
                onLoop={(l) => setMeta((m) => ({ ...m, loop: l }))}
              >
                {jsonOpen && (
                  <div className="jsonpanel">
                    <header>
                      <span style={{ flex: 1 }}>effect.json</span>
                      <button
                        className="btn"
                        onClick={() => {
                          navigator.clipboard?.writeText(jsonText);
                          notify('copied');
                        }}
                      >
                        copy
                      </button>
                      <button className="btn" disabled={!jsonDirty} style={{ opacity: jsonDirty ? 1 : 0.35 }} onClick={applyJson}>
                        apply
                      </button>
                      <button className="btn" onClick={() => setJsonOpen(false)}>
                        ×
                      </button>
                    </header>
                    <textarea
                      spellCheck={false}
                      value={jsonText}
                      onKeyDown={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        setJsonText(e.target.value);
                        setJsonDirty(true);
                      }}
                    />
                    {jsonErr && <div className="msg">{jsonErr}</div>}
                  </div>
                )}
              </Viewport>
            </ErrorBoundary>
          </div>
          {showGraph && <div className={'divider ' + dir} onPointerDown={dividerDown} />}
          <div className="pane" style={{ flex: 1, display: showGraph ? 'block' : 'none', background: 'var(--bg)' }}>
            <ErrorBoundary label="graph editor">
              <GraphEditor key={loadId} initial={initial} onChange={onGraphChange} />
            </ErrorBoundary>
          </div>
        </div>
      </div>
      {dragOver && (
        <div className="dropzone">
          <div>drop a .fx.json file or a share link</div>
        </div>
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
