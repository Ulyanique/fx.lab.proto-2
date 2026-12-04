import { useEffect, useRef, useState } from 'react';
import { Stage, runtime } from '../engine/stage';
import { useStore } from '../store';

export function Viewport() {
  const container = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const [error, setError] = useState('');
  const [rotate, setRotate] = useState(false);
  const [stats, setStats] = useState({ fps: 0, total: 0, time: 0 });

  useEffect(() => {
    let instance: Stage;
    try {
      instance = new Stage(container.current!);
      stage.current = instance;
    } catch (e) {
      console.error('Viewport initialization failed', e);
      setError('3D preview unavailable. Enable WebGL 2 and reload. You can still edit and export effects.');
      return;
    }
    const state = useStore.getState();
    instance.setGraph(state.graph);
    instance.playing = state.playing;
    const unsubscribe = useStore.subscribe((s, previous) => {
      if (s.graph !== previous.graph) instance.setGraph(s.graph);
      instance.playing = s.playing;
      if (s.restartTick !== previous.restartTick) instance.restart();
    });
    const timer = window.setInterval(() => {
      setStats({ fps: runtime.fps, total: runtime.total, time: runtime.time });
    }, 250);
    return () => {
      unsubscribe();
      window.clearInterval(timer);
      instance.dispose();
      stage.current = null;
    };
  }, []);

  return (
    <>
      <div ref={container} className="absolute inset-0" aria-label="3D particle preview" />
      {error ? <p role="alert" className="fx-preview-error">{error}</p> : (
        <>
          <div className="fx-vbtns">
            <button onClick={() => stage.current?.frameCamera()}>FRAME</button>
            <button className={rotate ? 'on' : ''} aria-pressed={rotate} onClick={() => {
              stage.current?.setAutoRotate(!rotate);
              setRotate(!rotate);
            }}>ORBIT</button>
          </div>
          <div className="fx-stats" aria-label="Preview statistics">
            <span>{stats.fps.toFixed(0)} FPS</span>
            <span>{stats.total.toLocaleString()} PARTICLES</span>
            <span>{stats.time.toFixed(2)} S</span>
          </div>
        </>
      )}
    </>
  );
}
