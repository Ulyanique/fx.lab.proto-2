export type PortType = 'float' | 'vec3' | 'particles';
export type ParamKind = 'float' | 'int' | 'enum' | 'bool' | 'color' | 'vec3' | 'ramp';
export type Vec3 = [number, number, number];
export type RampStop = [number, string];
export type ParamValue = number | boolean | string | Vec3 | RampStop[];

export interface PortDef {
  id: string;
  label?: string;
  type: PortType;
  /** default value: number (float), Vec3 (vec3) or hex string (vec3 color) */
  def?: number | Vec3 | string;
  min?: number;
  max?: number;
  step?: number;
  /** unconnected default is the global sample position / effect time */
  auto?: 'P' | 'time';
  color?: boolean;
}

export interface ParamDef {
  id: string;
  label?: string;
  kind: ParamKind;
  def: ParamValue;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
  /** only show in UI when predicate holds */
  showIf?: (p: Record<string, ParamValue>) => boolean;
}

export interface EmitCtx {
  id: string;
  uid: string;
  lod: number;
  /** GLSL expression of an input port, cast to the port type */
  i(port: string): string;
  /** GLSL variable name for an output port */
  o(port: string): string;
  /** float param -> uniform expression */
  f(param: string): string;
  /** vec3 / color param -> uniform vec3 expression */
  v3(param: string): string;
  /** static (compile time) param value */
  s<T = any>(param: string): T;
  /** ramp param evaluated at (float variable name) x */
  ramp(param: string, x: string): string;
  /** compile an input vec3 field port into a standalone GLSL function, returns its name */
  fieldFn(port: string): string;
}

export interface PCode {
  accel?: string;
  damp?: string;
  post?: string;
}

export type SinkKind = 'volume' | 'render' | 'light' | 'shake' | 'env' | 'post';

export interface NodeDef {
  type: string;
  label: string;
  cat: string;
  desc?: string;
  inputs: PortDef[];
  outputs: PortDef[];
  params: ParamDef[];
  emit?: (c: EmitCtx) => string;
  sink?: SinkKind;
  /** particle emitter: returns GLSL block + step count */
  psource?: (c: EmitCtx) => { code: string; steps: number };
  /** particle modifier */
  pmod?: (c: EmitCtx) => PCode;
}

export interface GraphNode {
  id: string;
  type: string;
  x: number;
  y: number;
  params: Record<string, ParamValue>;
}

export interface GraphEdge {
  /** "nodeId.portId" */
  from: string;
  /** "nodeId.portId" */
  to: string;
}

export interface CameraState {
  pos: Vec3;
  target: Vec3;
  fov: number;
}

export interface FxGraph {
  format: 'fxlab';
  version: 1;
  name: string;
  /** seconds, 0 = endless */
  duration: number;
  loop: boolean;
  camera?: CameraState;
  nodes: GraphNode[];
  edges: GraphEdge[];
}
