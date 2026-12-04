import { useEffect, useRef, useState, type ReactNode } from 'react';
import { getEngine, type EngineStatus, type FxEngine } from '../engine/engine';
import type { FxGraph } from '../engine/types';

export default function Viewport({
  fx,
  quality,
  onEngine,
  onDuration,
  onLoop,
  tools,
  children,
}: {
  fx: FxGraph;
  quality: number;
  onEngine: (e: FxEngine) => void;
  onDuration: (d: number) => void;
  onLoop: (l: boolean) => void;
  tools?: ReactNode;
  children?: ReactNode;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [eng, setEng] = useState<FxEngine | null>(null);
  const [status, setStatus] = useState<EngineStatus | null>(null);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    const e = getEngine(canvas.current!);
    (window as any).__fx = e;
    e.onStatus = (s) => {
      setStatus(s);
      (window as any).__status = s;
    };
    e.onPlayState = () => setPlaying(e.playing);
    e.start();
    setEng(e);
    onEngine(e);
    return () => e.stop();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    eng?.setGraph(fx);
  }, [eng, fx]);
  useEffect(() => {
    eng?.setQuality(quality);
  }, [eng, quality]);

  useEffect(() => {
    if (!eng) return;
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last > 66) {
        last = now;
        setT(eng.time);
        setPlaying(eng.playing);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [eng]);

  const D = fx.duration;
  const fmt = (v: number) => v.toFixed(2).padStart(5, '0');

  return (
    <div className="vp">
      <canvas ref={canvas} />
      <div className="hud">
        {status ? (
          <>
            <div>
              {status.fps.toFixed(0)} fps · {status.width}×{status.height} · vol {status.volumes} · fx {status.emitters} ·{' '}
              {(status.particles / 1000).toFixed(1)}k prt
            </div>
            {status.building && <div className="busy">compiling shaders…</div>}
            {status.error && <div className="err">{status.error}</div>}
          </>
        ) : (
          <div className="busy">init…</div>
        )}
      </div>
      <div className="vp-tools">{tools}</div>
      {children}
      <div className="timeline">
        <button className="tbtn" title="play / pause (space)" onClick={() => eng?.setPlaying(!eng.playing)}>
          {playing ? '❚❚' : '▶'}
        </button>
        <button className="tbtn" title="restart (R)" onClick={() => eng?.restart()}>
          ↺
        </button>
        {D > 0 ? (
          <input
            className="scrub"
            type="range"
            min={0}
            max={D}
            step={0.01}
            value={Math.min(t, D)}
            onChange={(e) => {
              eng?.setPlaying(false);
              eng?.seek(parseFloat(e.target.value));
            }}
          />
        ) : (
          <div style={{ flex: 1, height: 1, background: '#ffffff30' }} />
        )}
        <span className="time">
          {fmt(t)} / {D > 0 ? fmt(D) : '∞'}
        </span>
        <label>
          dur
          <input type="number" min={0} step={0.5} value={D} onChange={(e) => onDuration(Math.max(0, parseFloat(e.target.value) || 0))} />
        </label>
        <label style={{ cursor: 'pointer' }} onClick={() => onLoop(!fx.loop)}>
          loop <span className={'chk ' + (fx.loop ? 'on' : '')} />
        </label>
        <label>
          <select
            style={{ background: '#0008', border: '1px solid #ffffff25', color: '#fff', height: 20 }}
            value={speed}
            onChange={(e) => {
              const s = parseFloat(e.target.value);
              setSpeed(s);
              if (eng) eng.setSpeed(s);
            }}
          >
            {[0.1, 0.25, 0.5, 1, 2].map((s) => (
              <option key={s} value={s}>
                {s}×
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}
