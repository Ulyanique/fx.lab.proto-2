import { useState } from 'react';
import type { ParamDef, RampStop } from '../engine/types';

type Field<T> = {
  def: ParamDef;
  value: T;
  onStart: () => void;
  onChange: (value: T) => void;
};

export function NumField({ def, value, linked, onStart, onChange }: Field<number> & { linked: boolean }) {
  return (
    <label className={'fx-row' + (linked ? ' linked' : '')}>
      <span className="fx-lbl">{def.label}</span>
      <input className="fx-number" aria-label={def.label} type="number" value={value}
        min={def.min} max={def.max} step={def.step} disabled={linked} onFocus={onStart}
        onChange={(e) => {
          const n = e.target.valueAsNumber;
          if (Number.isFinite(n)) onChange(Math.max(def.min ?? -Infinity, Math.min(def.max ?? Infinity, n)));
        }} />
    </label>
  );
}

export function SelectField({ def, value, onStart, onChange }: Field<string>) {
  return (
    <label className="fx-row">
      <span className="fx-lbl">{def.label}</span>
      <select className="fx-sel" value={value} onChange={(e) => { onStart(); onChange(e.target.value); }}>
        {def.options?.map((option) => <option key={option}>{option}</option>)}
      </select>
    </label>
  );
}

export function BoolField({ def, value, onStart, onChange }: Field<boolean>) {
  return (
    <label className="fx-row fx-click">
      <span className="fx-lbl">{def.label}</span>
      <input type="checkbox" checked={value} onChange={(e) => { onStart(); onChange(e.target.checked); }} />
    </label>
  );
}

export function ColorField({ def, value, onStart, onChange }: Field<string>) {
  return (
    <label className="fx-row fx-click">
      <span className="fx-lbl">{def.label}</span>
      <span className="fx-val"><i className="fx-swatch" style={{ background: value }} />{value}</span>
      <input className="fx-color" aria-label={def.label} type="color" value={value}
        onFocus={onStart} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function RampField({ def, stops, onStart, onChange }: Omit<Field<RampStop[]>, 'value'> & { stops: RampStop[] }) {
  const [selected, setSelected] = useState(0);
  const index = Math.min(selected, stops.length - 1);
  const stop = stops[index];
  const update = (patch: Partial<RampStop>) => onChange(stops.map((s, i) => i === index ? { ...s, ...patch } : s));
  return (
    <div className="fx-ramp">
      <div className="fx-lbl">{def.label}</div>
      <div className="fx-bar" style={{ background: `linear-gradient(to right, ${[...stops].sort((a, b) => a.p - b.p).map((s) => `${s.c} ${s.p * 100}%`).join(', ')})` }}
        title="Double-click to add a color stop" onDoubleClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          onStart();
          onChange([...stops, { p: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)), c: stop?.c ?? '#ffffff' }]);
          setSelected(stops.length);
        }}>
        {stops.map((s, i) => <button key={i} className={'fx-stop' + (i === index ? ' sel' : '')}
          aria-label={`Select color stop ${i + 1}`} aria-pressed={i === index}
          style={{ left: `${s.p * 100}%` }} onDoubleClick={(e) => e.stopPropagation()} onClick={() => setSelected(i)} />)}
      </div>
      {stop && <div className="fx-ramp-ctl">
        <label className="fx-swatch-btn" style={{ background: stop.c }}>
          <input type="color" aria-label="Stop color" value={stop.c} onFocus={onStart} onChange={(e) => update({ c: e.target.value })} />
        </label>
        <input aria-label="Stop position" className="fx-ramp-position" type="range" min="0" max="1" step="0.01" value={stop.p}
          onPointerDown={onStart} onKeyDown={(e) => { if (e.key.startsWith('Arrow')) onStart(); }}
          onChange={(e) => update({ p: Number(e.target.value) })} />
        <button className="fx-mini" aria-label="Delete color stop" disabled={stops.length <= 2} onClick={() => {
          onStart(); onChange(stops.filter((_, i) => i !== index)); setSelected(0);
        }}>−</button>
      </div>}
    </div>
  );
}
