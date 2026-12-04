import { useRef, useState, type ReactNode } from 'react';
import type { RampStop, Vec3 } from '../engine/types';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const decimals = (step: number) => Math.max(0, Math.min(5, Math.ceil(-Math.log10(step || 0.01) - 1e-9)));
const fmt = (v: number, step: number, int?: boolean) => (int ? String(Math.round(v)) : Number(v).toFixed(decimals(step)));

export function Row({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="row">
      <span className="lbl" title={label}>
        {label}
      </span>
      <div className="val">{children}</div>
    </div>
  );
}

export function NumField({
  value,
  onChange,
  min,
  max,
  step = 0.01,
  int,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  int?: boolean;
}) {
  const [edit, setEdit] = useState(false);
  const [txt, setTxt] = useState('');
  const drag = useRef<{ x: number; v: number; moved: boolean; w: number } | null>(null);
  const finite = min !== undefined && max !== undefined && Number.isFinite(min) && Number.isFinite(max) && max > min;
  const val = Number.isFinite(value) ? value : 0;
  const pct = finite ? clamp((val - min!) / (max! - min!), 0, 1) * 100 : 0;

  const commit = () => {
    const v = parseFloat(txt.replace(',', '.'));
    if (Number.isFinite(v)) onChange(int ? Math.round(v) : v);
    setEdit(false);
  };

  return (
    <div
      className="num nodrag nopan nowheel"
      onPointerDown={(e) => {
        if (edit) return;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, v: val, moved: false, w: (e.currentTarget as HTMLElement).clientWidth || 60 };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.x;
        if (!d.moved && Math.abs(dx) < 3) return;
        d.moved = true;
        const fine = e.shiftKey ? 0.1 : 1;
        let v = finite ? d.v + (dx / d.w) * (max! - min!) * fine : d.v + dx * (step || 0.01) * 2 * fine;
        const q = (step || 0.01) * (e.shiftKey ? 0.1 : 1);
        v = Math.round(v / q) * q;
        if (int) v = Math.round(v);
        if (finite) v = clamp(v, min!, max!);
        onChange(Number(v.toFixed(5)));
      }}
      onPointerUp={() => {
        const d = drag.current;
        drag.current = null;
        if (d && !d.moved) {
          setTxt(fmt(val, step, int));
          setEdit(true);
        }
      }}
    >
      {finite && <div className="fill" style={{ width: pct + '%' }} />}
      {edit ? (
        <input
          autoFocus
          value={txt}
          onChange={(e) => setTxt(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') commit();
            if (e.key === 'Escape') setEdit(false);
          }}
          onFocus={(e) => e.target.select()}
        />
      ) : (
        <span>{fmt(val, step, int)}</span>
      )}
    </div>
  );
}

export function Vec3Field({
  value,
  onChange,
  min,
  max,
  step,
}: {
  value: Vec3;
  onChange: (v: Vec3) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  const v = Array.isArray(value) ? value : [0, 0, 0];
  return (
    <>
      {[0, 1, 2].map((i) => (
        <NumField
          key={i}
          value={v[i]}
          min={undefined}
          max={undefined}
          step={step ?? 0.05}
          onChange={(x) => {
            const n = [...v] as Vec3;
            n[i] = x;
            onChange(n);
          }}
        />
      ))}
      <span hidden>
        {min}
        {max}
      </span>
    </>
  );
}

export function SelectField({ value, options, onChange }: { value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <select className="sel nodrag nopan nowheel" value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
}

export function CheckField({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return <div className={'toggle nodrag nopan ' + (value ? 'on' : '')} onClick={() => onChange(!value)} />;
}

export function ColorField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const hex = typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : '#000000';
  return (
    <>
      <div className="swatch nodrag nopan" style={{ background: hex }}>
        <input type="color" value={hex} onChange={(e) => onChange(e.target.value)} />
      </div>
      <span className="swatch-hex">{hex.slice(1)}</span>
    </>
  );
}

const mixHex = (a: string, b: string, t: number) => {
  const pa = parseInt(a.slice(1), 16),
    pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
};

export function RampField({ value, onChange }: { value: RampStop[]; onChange: (v: RampStop[]) => void }) {
  const stops =
    Array.isArray(value) && value.length
      ? value
      : ([
          [0, '#000000'],
          [1, '#ffffff'],
        ] as RampStop[]);
  const [sel, setSel] = useState(0);
  const bar = useRef<HTMLDivElement>(null);
  const dragIdx = useRef<number | null>(null);
  const s = Math.min(sel, stops.length - 1);
  const grad = `linear-gradient(90deg, ${stops.map((t) => `${t[1]} ${(t[0] * 100).toFixed(1)}%`).join(', ')})`;

  const setStop = (i: number, p: Partial<{ pos: number; col: string }>) => {
    const n = stops.map((t) => [...t] as RampStop);
    if (p.pos !== undefined) {
      const lo = i > 0 ? n[i - 1][0] : 0;
      const hi = i < n.length - 1 ? n[i + 1][0] : 1;
      n[i][0] = clamp(p.pos, lo, hi);
    }
    if (p.col !== undefined) n[i][1] = p.col;
    onChange(n);
  };

  const posFromEvent = (e: React.PointerEvent) => {
    const r = bar.current!.getBoundingClientRect();
    return clamp((e.clientX - r.left) / r.width, 0, 1);
  };

  return (
    <div className="ramp nodrag nopan nowheel">
      <div
        className="bar"
        ref={bar}
        style={{ background: grad }}
        onDoubleClick={(e) => {
          const r = bar.current!.getBoundingClientRect();
          const p = clamp((e.clientX - r.left) / r.width, 0, 1);
          let i = stops.findIndex((t) => t[0] > p);
          if (i < 0) i = stops.length;
          const a = stops[Math.max(0, i - 1)],
            b = stops[Math.min(stops.length - 1, i)];
          const t = b[0] > a[0] ? (p - a[0]) / (b[0] - a[0]) : 0;
          const n = [...stops.map((x) => [...x] as RampStop)];
          n.splice(i, 0, [p, mixHex(a[1], b[1], clamp(t, 0, 1))]);
          onChange(n);
          setSel(i);
        }}
      />
      <div className="marks">
        {stops.map((t, i) => (
          <div
            key={i}
            className={'mk ' + (i === s ? 'on' : '')}
            style={{ left: t[0] * 100 + '%' }}
            onPointerDown={(e) => {
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              dragIdx.current = i;
              setSel(i);
            }}
            onPointerMove={(e) => {
              if (dragIdx.current === i) setStop(i, { pos: posFromEvent(e) });
            }}
            onPointerUp={() => (dragIdx.current = null)}
          />
        ))}
      </div>
      <div className="tools">
        <div className="swatch" style={{ background: stops[s][1], flex: '0 0 34px' }}>
          <input type="color" value={stops[s][1]} onChange={(e) => setStop(s, { col: e.target.value })} />
        </div>
        <NumField value={stops[s][0]} min={0} max={1} step={0.01} onChange={(v) => setStop(s, { pos: v })} />
        <button
          className="mini"
          title="add stop"
          onClick={() => {
            const i = Math.min(s + 1, stops.length);
            const a = stops[s],
              b = stops[Math.min(stops.length - 1, s + 1)];
            const n = stops.map((x) => [...x] as RampStop);
            const pos = b === a ? clamp(a[0] - 0.1, 0, 1) : (a[0] + b[0]) / 2;
            n.splice(b === a ? s : i, 0, [pos, mixHex(a[1], b[1], 0.5)]);
            n.sort((x, y) => x[0] - y[0]);
            onChange(n);
            setSel(b === a ? s : i);
          }}
        >
          +
        </button>
        <button
          className="mini"
          title="remove stop"
          onClick={() => {
            if (stops.length <= 2) return;
            onChange(stops.filter((_, i) => i !== s));
            setSel(Math.max(0, s - 1));
          }}
        >
          −
        </button>
      </div>
    </div>
  );
}
