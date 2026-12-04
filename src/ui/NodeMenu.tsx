import { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, NODE_DEFS } from '../engine/nodes';

export default function NodeMenu({ x, y, onPick, onClose }: { x: number; y: number; onPick: (type: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  const items = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = NODE_DEFS.filter((d) => !s || d.label.toLowerCase().includes(s) || d.cat.toLowerCase().includes(s) || d.type.includes(s) || (d.desc ?? '').toLowerCase().includes(s));
    return list.sort((a, b) => CATEGORIES.indexOf(a.cat) - CATEGORIES.indexOf(b.cat));
  }, [q]);

  useEffect(() => setIdx(0), [q]);
  useEffect(() => {
    const away = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    window.addEventListener('mousedown', away, true);
    return () => window.removeEventListener('mousedown', away, true);
  }, [onClose]);
  useEffect(() => {
    ref.current?.querySelector('.it.act')?.scrollIntoView({ block: 'nearest' });
  }, [idx]);

  const left = Math.min(x, window.innerWidth - 262);
  const top = Math.min(y, window.innerHeight - 372);
  let lastCat = '';

  return (
    <div className="menu" ref={ref} style={{ left, top }}>
      <input
        autoFocus
        placeholder="add node…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') onClose();
          else if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(items.length - 1, i + 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
          else if (e.key === 'Enter' && items[idx]) onPick(items[idx].type);
        }}
      />
      <div className="list">
        {items.map((d, i) => {
          const head = d.cat !== lastCat ? <div className="cat" key={'c' + d.cat}>{d.cat}</div> : null;
          lastCat = d.cat;
          return (
            <div key={d.type}>
              {head}
              <button className={'it ' + (i === idx ? 'act' : '')} onMouseEnter={() => setIdx(i)} onClick={() => onPick(d.type)}>
                <span>{d.label}</span>
                <small>{d.desc ?? ''}</small>
              </button>
            </div>
          );
        })}
        {!items.length && <div className="cat">no match</div>}
      </div>
    </div>
  );
}
