/**
 * Modelo de datos central de CircuitMay (multi-hoja y extensible para Etapas 2–6).
 */

export interface Point {
  x: number;
  y: number;
}

export type Rotation = 0 | 90 | 180 | 270;
export type SymbolStandard = 'IEC' | 'ANSI';
export type ThemeMode = 'dark' | 'light';
export type DesignationFormat = 'classic' | 'IEC81346';
export type SheetSize = 'A4' | 'A3' | 'A2';
export type ColorMode = 'voltage' | 'power';
export type IntegrationMethod = 'trapezoidal' | 'backward_euler';

export type EditorMode =
  | 'select'
  | 'component'
  | 'wire'
  | 'junction'
  | 'netLabel'
  | 'text'
  | 'bus'
  | 'terminal'
  | 'generator'
  | 'probeV'
  | 'probeI'
  | 'instrument'
  | 'shapeLine'
  | 'shapeBox'
  | 'shapeCircle';

export type PinElectricalType =
  | 'passive'
  | 'input'
  | 'output'
  | 'bidirectional'
  | 'power'
  | 'ground';

export interface PinDef {
  id: string;
  name: string;
  /** Coordenadas relativas al centro del componente en unidades de rejilla (1 unidad = 20 px = 0.1 in / 2.54 mm) */
  x: number;
  y: number;
  type: PinElectricalType;
}

export type ParamType = 'number' | 'string' | 'boolean' | 'select';

export interface ParamDef {
  key: string;
  label: string;
  type: ParamType;
  defaultValue: number | string | boolean;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: { value: string; label: string }[];
  advanced?: boolean;
}

export type ModelType =
  | 'resistor'
  | 'potentiometer'
  | 'capacitor'
  | 'inductor'
  | 'transformer'
  | 'vsource_dc'
  | 'vsource_ac'
  | 'vsource_pwm'
  | 'vsource_3phase'
  | 'isource_dc'
  | 'vcvs'
  | 'vccs'
  | 'ccvs'
  | 'cccs'
  | 'diode'
  | 'zener'
  | 'led'
  | 'bridge_rectifier'
  | 'bjt_npn'
  | 'bjt_pnp'
  | 'mosfet_n'
  | 'mosfet_p'
  | 'jfet_n'
  | 'igbt'
  | 'igbt_half_bridge'
  | 'igbt_3phase_bridge'
  | 'scr'
  | 'triac'
  | 'diac'
  | 'optocoupler'
  | 'opamp'
  | 'comparator'
  | 'timer555'
  | 'regulator'
  | 'switch_spst'
  | 'switch_spdt'
  | 'pushbutton'
  | 'relay'
  | 'contactor'
  | 'fuse'
  | 'motor_dc'
  | 'lamp'
  | 'gate_and'
  | 'gate_or'
  | 'gate_not'
  | 'gate_nand'
  | 'gate_nor'
  | 'gate_xor'
  | 'gate_xnor'
  | 'gate_buffer'
  | 'ff_d'
  | 'ff_jk'
  | 'counter_4bit'
  | 'seven_seg'
  | 'logic_input'
  | 'logic_probe'
  | 'clock'
  | 'voltmeter'
  | 'voltmeter_ac'
  | 'ammeter'
  | 'ammeter_ac'
  | 'wattmeter'
  | 'ohmmeter'
  | 'freq_counter'
  | 'multimeter'
  | 'oscilloscope'
  | 'logic_analyzer'
  | 'probe_v'
  | 'probe_i'
  | 'sensor_4_20ma'
  | 'sensor_volt'
  | 'sensor_fuel_0_10v'
  | 'sensor_prox_3w'
  | 'sensor_switch_2w'
  | 'rocker_switch'
  | 'relay_dpdt'
  | 'relay_spst'
  | 'diode_dual'
  | 'dcdc_converter'
  | 'valve_prop'
  | 'valve_onoff'
  | 'industrial_controller'
  | 'plc_modular'
  | 'mcu_board'
  | 'ground'
  | 'vcc'
  | 'terminal'
  | 'placeholder';

export interface ComponentDefinition {
  id: string;
  name: string;
  category: string;
  subcategory: string;
  manufacturer: string;
  library: string;
  description: string;
  aliases: string[];
  refPrefix: string;
  iec81346Prefix: string;
  symbolId: string;
  packageName?: string;
  pins: PinDef[];
  params: ParamDef[];
  modelType: ModelType;
  /** Parámetros ocultos o fijos propios del dispositivo (ej. Vf de un LED rojo vs azul) */
  fixedParams?: Record<string, number | string | boolean>;
  /** Etapa futura (2 o 3). Si es > 1, el componente aparece como marcador deshabilitado */
  stage?: number;
  disabledReason?: string;
}

export interface ComponentInstance {
  id: string;
  definitionId: string;
  refDes: string;
  /** Posición en unidades de rejilla */
  x: number;
  y: number;
  rotation: Rotation;
  mirrorX: boolean;
  mirrorY: boolean;
  params: Record<string, number | string | boolean>;
  /** Estado interactivo en vivo (ej. interruptor cerrado, posición de potenciómetro 0..1, fuente de mando) */
  liveState?: Record<string, number | boolean | string>;
}

export interface Wire {
  id: string;
  /** Puntos en unidades de rejilla */
  points: Point[];
  netName?: string;
  isBus?: boolean;
}

export interface NetLabel {
  id: string;
  name: string;
  x: number;
  y: number;
}

export interface TextAnnotation {
  id: string;
  text: string;
  x: number;
  y: number;
  fontSize?: number;
}

export interface GraphicShape {
  id: string;
  kind: 'line' | 'box' | 'circle';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Sheet {
  id: string;
  name: string;
  number: number;
  components: ComponentInstance[];
  wires: Wire[];
  junctions: Point[];
  netLabels: NetLabel[];
  texts: TextAnnotation[];
  shapes: GraphicShape[];
}

export interface ProjectMetadata {
  title: string;
  author: string;
  date: string;
  revision: string;
  description?: string;
}

export interface ProjectSettings {
  standard: SymbolStandard;
  theme: ThemeMode;
  designationFormat: DesignationFormat;
  sheetSize: SheetSize;
  showGrid: boolean;
  showTitleBlock: boolean;
  showFloatingValues: boolean;
  gridSpacingPx: number; // 20 px = 0.1 in / 2.54 mm
}

export interface ScopeConfig {
  id: string;
  title: string;
  componentId: string;
  /** Componente secundario para modo XY */
  xyComponentId?: string;
  showVoltage: boolean;
  showCurrent: boolean;
  xyMode: boolean;
  autoScale: boolean;
  vScale: number; // V/div
  iScale: number; // A/div
  timeWindowMs: number;
}

export interface Project {
  version: string;
  metadata: ProjectMetadata;
  settings: ProjectSettings;
  devicesPalette: string[];
  sheets: Sheet[];
  activeSheetId: string;
  scopes: ScopeConfig[];
}

export interface SimError {
  code:
    | 'NO_GROUND'
    | 'VOLTAGE_LOOP'
    | 'SINGULAR_MATRIX'
    | 'CONVERGENCE_FAILED'
    | 'FLOATING_NODE'
    | 'INVALID_COMPONENT';
  message: string;
  componentId?: string;
  nodeId?: number;
}

export interface ERCMessage {
  id: string;
  severity: 'error' | 'warning';
  message: string;
  componentId?: string;
  x?: number;
  y?: number;
}

export interface ScopeSample {
  t: number;
  v: number;
  i: number;
}

export interface SimulationFrame {
  time: number;
  dt: number;
  stepCount: number;
  /** Voltaje por ID de nodo eléctrico (nodo 0 = tierra = 0 V) */
  nodeVoltages: Record<number, number>;
  /** Voltaje por pin de cada componente: componentId -> array de voltajes por índice de pin */
  pinVoltages: Record<string, number[]>;
  /** Corriente principal (o por rama) por componente */
  componentCurrents: Record<string, number>;
  /** Corrientes por pin (para cables multi-pin y flujo de corriente Falstad) */
  pinCurrents: Record<string, number[]>;
  /** Potencia instantánea por componente (+ consume, - entrega) */
  componentPowers: Record<string, number>;
  /** Corriente por cable (wireId -> A) */
  wireCurrents: Record<string, number>;
  /** Corriente exacta por segmento de cada cable (wireId -> array de A en dirección points[i]->points[i+1]) */
  wireSegmentCurrents?: Record<string, number[]>;
  /** Voltaje por cable (wireId -> V) */
  wireVoltages: Record<string, number>;
  /** Máximo voltaje absoluto en el circuito (para normalización de color Falstad) */
  maxAbsVoltage: number;
  /** Máxima potencia absoluta en el circuito */
  maxAbsPower: number;
  /** Estados extra de visualización (ej. LED encendido 0..1, motor rpm, 7-seg bits, sonda lógica) */
  visualStates: Record<string, Record<string, number | boolean | string>>;
  /** Muestras recientes para osciloscopios: componentId -> muestras del lote */
  scopeSamples: Record<string, ScopeSample[]>;
  /** Errores de simulación si los hay */
  errors: SimError[];
}

export interface SimulationConfig {
  dt: number; // segundos, ej. 20e-6
  stepsPerFrame: number;
  integration: IntegrationMethod;
  maxNewtonIterations: number;
}

/**
 * Gancho arquitectónico para co-simulación (Etapas 2–6):
 * permite acoplar motores externos (firmware MCU, ciclo PLC, dominio mecánico/térmico).
 */
export interface CosimDomainAdapter {
  readonly domainId: string;
  reset(): void;
  step(time: number, dt: number, analogInputs: Record<string, number>): Record<string, number>;
}

/**
 * Gancho arquitectónico para plugins de componentes y modelos (Etapas 2–6).
 */
export interface SimuPlantPlugin {
  id: string;
  name: string;
  version: string;
  components: ComponentDefinition[];
}

export type CircuitMayPlugin = SimuPlantPlugin;
