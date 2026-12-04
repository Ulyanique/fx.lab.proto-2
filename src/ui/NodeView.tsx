import { createContext, memo, useContext } from 'react';
import { Handle, Position } from '@xyflow/react';
import { getDef } from '../engine/nodes';
import type { ParamValue, RampStop, Vec3 } from '../engine/types';
import { CheckField, ColorField, NumField, RampField, Row, SelectField, Vec3Field } from './fields';

export const PORT_COLOR: Record<string, string> = { float: '#8d8d98', vec3: '#e3a24a', particles: '#4fb3a6' };
export const CAT_COLOR: Record<string, string> = {
  Input: '#6d6d78',
  Math: '#6d6d78',
  Noise: '#7f98b4',
  Shape: '#9a8ac0',
  Space: '#7f98b4',
  Color: '#c0a060',
  Pyro: '#ff6a1f',
  Particles: '#4fb3a6',
  Output: '#ffffff',
};

export const EditorCtx = createContext<{ setParam: (id: string, key: string, v: ParamValue) => void; connected: Set<string> }>({
  setParam: () => {},
  connected: new Set(),
});

function NodeView({ id, data, selected }: any) {
  const { setParam, connected } = useContext(EditorCtx);
  const def = getDef(data.type);
  if (!def) return <div className="fxnode">unknown: {String(data.type)}</div>;
  const params: Record<string, ParamValue> = data.params ?? {};
  const set = (k: string) => (v: ParamValue) => setParam(id, k, v);

  return (
    <div className={'fxnode' + (selected ? ' sel' : '')} title={def.desc}>
      <div className="head">
        <i style={{ background: CAT_COLOR[def.cat] ?? '#666' }} />
        {def.label}
      </div>

      {def.outputs.map((o) => (
        <div className="prow out" key={o.id}>
          <span className="plabel">{o.label ?? o.id}</span>
          <Handle className="fxh" type="source" position={Position.Right} id={o.id} style={{ background: PORT_COLOR[o.type] }} />
        </div>
      ))}

      {def.inputs.map((i) => {
        const isC = connected.has(`${id}.${i.id}`);
        const label = i.label ?? i.id;
        const handle = (
          <Handle className="fxh" type="target" position={Position.Left} id={i.id} style={{ background: PORT_COLOR[i.type] }} />
        );
        const v = (params[i.id] ?? i.def) as any;
        let field: React.ReactNode = null;
        if (!isC && i.type !== 'particles' && !i.auto) {
          if (i.type === 'float')
            field = (
              <NumField
                value={Number(v)}
                min={i.min}
                max={i.max}
                step={i.step ?? (Math.abs(Number(i.def)) >= 100 ? 1 : 0.01)}
                onChange={set(i.id) as any}
              />
            );
          else if (i.color) field = <ColorField value={String(v)} onChange={set(i.id) as any} />;
          else field = <Vec3Field value={v as Vec3} onChange={set(i.id) as any} />;
        }
        if (field) {
          return (
            <div className="row" key={i.id} style={{ position: 'relative' }}>
              {handle}
              <span className="lbl">{label}</span>
              <div className="val">{field}</div>
            </div>
          );
        }
        return (
          <div className="prow" key={i.id}>
            {handle}
            <span className="plabel">{label}</span>
            {!isC && i.auto && <span className="auto">{i.auto === 'P' ? 'world P' : 'effect t'}</span>}
          </div>
        );
      })}

      {def.params.some((p) => !p.showIf || p.showIf(params)) && <div className="sect" />}
      {def.params.map((p) => {
        if (p.showIf && !p.showIf(params)) return null;
        const v = (params[p.id] ?? p.def) as any;
        const label = p.label ?? p.id;
        switch (p.kind) {
          case 'float':
            return (
              <Row key={p.id} label={label}>
                <NumField value={Number(v)} min={p.min} max={p.max} step={p.step} onChange={set(p.id) as any} />
              </Row>
            );
          case 'int':
            return (
              <Row key={p.id} label={label}>
                <NumField value={Number(v)} min={p.min} max={p.max} step={1} int onChange={set(p.id) as any} />
              </Row>
            );
          case 'enum':
            return (
              <Row key={p.id} label={label}>
                <SelectField value={String(v)} options={p.options ?? []} onChange={set(p.id) as any} />
              </Row>
            );
          case 'bool':
            return (
              <Row key={p.id} label={label}>
                <CheckField value={!!v} onChange={set(p.id) as any} />
              </Row>
            );
          case 'color':
            return (
              <Row key={p.id} label={label}>
                <ColorField value={String(v)} onChange={set(p.id) as any} />
              </Row>
            );
          case 'vec3':
            return (
              <Row key={p.id} label={label}>
                <Vec3Field value={v as Vec3} min={p.min} max={p.max} step={p.step} onChange={set(p.id) as any} />
              </Row>
            );
          case 'ramp':
            return (
              <div key={p.id}>
                <div className="row" style={{ height: 16 }}>
                  <span className="lbl" style={{ width: 'auto' }}>
                    {label}
                  </span>
                </div>
                <RampField value={v as RampStop[]} onChange={set(p.id) as any} />
              </div>
            );
          default:
            return null;
        }
      })}
      <div style={{ height: 4 }} />
    </div>
  );
}

export default memo(NodeView);
