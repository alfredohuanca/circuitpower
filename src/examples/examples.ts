/**
 * Catálogo de 26 circuitos de ejemplo navegables desde el menú Ejemplos.
 * Incluye los circuitos exactos de las pruebas de aceptación (sección 4.9).
 */

import { createEmptyProject } from '../core/serialization';
import type { ComponentInstance, Point, Project, ScopeConfig, Wire } from '../core/types';
import { buildDefaultParams, getDefinitionById } from '../library/registry';

export interface ExampleCircuit {
  id: string;
  name: string;
  category: string;
  description: string;
  dt: number;
  stepsPerFrame: number;
  build: () => Project;
}

function makeComp(
  id: string,
  definitionId: string,
  refDes: string,
  x: number,
  y: number,
  overrides: Record<string, number | string | boolean> = {},
  rotation: 0 | 90 | 180 | 270 = 0
): ComponentInstance {
  const def = getDefinitionById(definitionId);
  const base = def ? buildDefaultParams(def) : {};
  return {
    id,
    definitionId,
    refDes,
    x,
    y,
    rotation,
    mirrorX: false,
    mirrorY: false,
    params: { ...base, ...overrides },
  };
}

function makeWire(id: string, pts: [number, number][]): Wire {
  return {
    id,
    points: pts.map(([x, y]) => ({ x, y })),
  };
}

function buildProject(
  title: string,
  components: ComponentInstance[],
  wires: Wire[],
  scopes: ScopeConfig[] = [],
  junctions: Point[] = []
): Project {
  const proj = createEmptyProject(title);
  proj.sheets[0].components = components;
  proj.sheets[0].wires = wires;
  proj.sheets[0].junctions = junctions;
  proj.scopes = scopes;
  return proj;
}

export const EXAMPLE_CIRCUITS: ExampleCircuit[] = [
  // 1. RC escalón 5V (Prueba de aceptación 1)
  {
    id: 'rc_step',
    name: '1. Circuito RC (R=1kΩ, C=1µF, 5V)',
    category: 'Básicos',
    description: 'Carga de capacitor RC: V_C(τ = 1 ms) ≈ 3,16 V.',
    dt: 20e-6,
    stepsPerFrame: 8,
    build: () =>
      buildProject(
        'Circuito RC — Escalón 5V',
        [
          makeComp('v1', 'vsrc_dc', 'V1', 6, 10, { voltage: 5 }),
          makeComp('r1', 'res_generic', 'R1', 12, 8, { resistance: 1000 }),
          makeComp('c1', 'cap_ceramic', 'C1', 16, 10, { capacitance: 1e-6 }, 90),
          makeComp('gnd1', 'gnd', 'GND', 6, 13),
        ],
        [
          makeWire('w1', [[6, 8], [10, 8]]),
          makeWire('w2', [[14, 8], [16, 8]]),
          makeWire('w3', [[16, 12], [6, 12]]),
          makeWire('w4', [[6, 12], [6, 13]]),
        ],
        [
          {
            id: 'sc-rc-c1',
            title: 'C1 (Voltaje y Corriente)',
            componentId: 'c1',
            showVoltage: true,
            showCurrent: true,
            xyMode: false,
            autoScale: true,
            vScale: 2,
            iScale: 0.002,
            timeWindowMs: 5,
          },
        ]
      ),
  },

  // 2. RLC serie subamortiguado (Prueba de aceptación 2)
  {
    id: 'rlc_underdamped',
    name: '2. RLC Serie Subamortiguado',
    category: 'Básicos',
    description: 'Oscilación subamortiguada con f0 = 1/(2π√(LC)) ≈ 1591 Hz.',
    dt: 10e-6,
    stepsPerFrame: 12,
    build: () =>
      buildProject(
        'RLC Serie Subamortiguado',
        [
          makeComp('v1', 'vsrc_dc', 'V1', 6, 10, { voltage: 10 }),
          makeComp('r1', 'res_generic', 'R1', 10, 8, { resistance: 10 }),
          makeComp('l1', 'ind_generic', 'L1', 15, 8, { inductance: 10e-3, seriesR: 0.01 }),
          makeComp('c1', 'cap_ceramic', 'C1', 19, 10, { capacitance: 1e-6 }, 90),
          makeComp('gnd1', 'gnd', 'GND', 6, 13),
        ],
        [
          makeWire('w1', [[6, 8], [8, 8]]),
          makeWire('w2', [[12, 8], [13, 8]]),
          makeWire('w3', [[17, 8], [19, 8]]),
          makeWire('w4', [[19, 12], [6, 12], [6, 13]]),
        ],
        [
          {
            id: 'sc-rlc-c1',
            title: 'C1 (Oscilación RLC)',
            componentId: 'c1',
            showVoltage: true,
            showCurrent: true,
            xyMode: false,
            autoScale: true,
            vScale: 5,
            iScale: 0.05,
            timeWindowMs: 5,
          },
        ]
      ),
  },

  // 3. Rectificador onda completa 120Vrms / 60Hz (Prueba de aceptación 3)
  {
    id: 'full_wave_rectifier',
    name: '3. Rectificador Onda Completa 120Vrms/60Hz',
    category: 'Rectificación y Fuentes',
    description: 'Puente de diodos con fuente 120 V RMS 60 Hz y filtro RC.',
    dt: 100e-6,
    stepsPerFrame: 10,
    build: () =>
      buildProject(
        'Rectificador Onda Completa 120Vrms/60Hz',
        [
          makeComp('vac', 'vsrc_ac_120v60', 'V1', 6, 10, { amplitude: 169.7056, frequency: 60 }),
          makeComp('br1', 'bridge_4a', 'BR1', 13, 10, { vf: 0.7, rs: 0.1 }),
          makeComp('c1', 'cap_elec', 'C1', 19, 10, { capacitance: 470e-6 }, 90),
          makeComp('r1', 'res_generic', 'R1', 24, 10, { resistance: 1000 }, 90),
          makeComp('gnd1', 'gnd', 'GND', 19, 14),
        ],
        [
          makeWire('w1', [[6, 8], [11, 8], [11, 9]]),
          makeWire('w2', [[6, 12], [11, 12], [11, 11]]),
          makeWire('w3', [[15, 9], [19, 9], [19, 8]]),
          makeWire('w4', [[19, 8], [24, 8]]),
          makeWire('w5', [[15, 11], [19, 11], [19, 12]]),
          makeWire('w6', [[19, 12], [24, 12]]),
          makeWire('w7', [[19, 12], [19, 14]]),
        ],
        [
          {
            id: 'sc-rect-r1',
            title: 'R1 (Salida DC filtrada)',
            componentId: 'r1',
            showVoltage: true,
            showCurrent: true,
            xyMode: false,
            autoScale: true,
            vScale: 50,
            iScale: 0.1,
            timeWindowMs: 40,
          },
          {
            id: 'sc-rect-vac',
            title: 'V1 (Entrada 120Vrms 60Hz)',
            componentId: 'vac',
            showVoltage: true,
            showCurrent: false,
            xyMode: false,
            autoScale: true,
            vScale: 50,
            iScale: 0.5,
            timeWindowMs: 40,
          },
        ]
      ),
  },

  // 4. Divisor de voltaje con potenciómetro en vivo (Prueba de aceptación 4)
  {
    id: 'pot_divider',
    name: '4. Divisor de Voltaje con Potenciómetro',
    category: 'Básicos',
    description: 'Ajusta el potenciómetro en vivo (clic o deslizador) y observa el voltaje de salida.',
    dt: 100e-6,
    stepsPerFrame: 10,
    build: () =>
      buildProject(
        'Divisor de Voltaje con Potenciómetro',
        [
          makeComp('v1', 'vsrc_dc', 'V1', 6, 10, { voltage: 10 }),
          makeComp('rv1', 'pot_linear', 'RV1', 14, 10, { resistance: 10000, position: 0.5 }),
          makeComp('vm1', 'inst_voltmeter', 'VM1', 14, 6),
          makeComp('gnd1', 'gnd', 'GND', 6, 13),
        ],
        [
          makeWire('w1', [[6, 8], [12, 8], [12, 10]]),
          makeWire('w2', [[16, 10], [16, 12], [6, 12], [6, 13]]),
          makeWire('w4', [[14, 8], [14, 6], [12, 6]]),
          makeWire('w5', [[16, 6], [16, 12]]),
        ],
        [
          {
            id: 'sc-pot',
            title: 'RV1 (Voltaje Cursor)',
            componentId: 'rv1',
            showVoltage: true,
            showCurrent: true,
            xyMode: false,
            autoScale: true,
            vScale: 5,
            iScale: 0.001,
            timeWindowMs: 20,
          },
        ]
      ),
  },

  // 5. MOSFET como interruptor con carga inductiva + diodo de rueda libre (Prueba de aceptación 5)
  {
    id: 'mosfet_inductive',
    name: '5. MOSFET Interruptor + Carga Inductiva + Rueda Libre',
    category: 'Semiconductores y Potencia',
    description: 'Conmutación de carga RL mediante MOSFET N con diodo antiparalelo de protección.',
    dt: 20e-6,
    stepsPerFrame: 15,
    build: () =>
      buildProject(
        'MOSFET con Carga Inductiva y Diodo de Rueda Libre',
        [
          makeComp('vbus', 'vsrc_dc', 'V1', 22, 10, { voltage: 24 }),
          makeComp('vpwm', 'vsrc_pwm', 'V2', 6, 12, { frequency: 500, duty: 0.5, vHigh: 10, vLow: 0 }),
          makeComp('q1', 'nmos_irf540', 'Q1', 13, 12, { vth: 3, ron: 0.05 }),
          makeComp('r1', 'res_generic', 'R1', 14, 6, { resistance: 10 }, 90),
          makeComp('l1', 'ind_generic', 'L1', 14, 10, { inductance: 10e-3, seriesR: 0.1 }, 90),
          makeComp('d1', 'diode_uf4007', 'D1', 18, 8, { vf: 0.7, rs: 0.05 }, 270),
          makeComp('gnd1', 'gnd', 'GND', 14, 16),
        ],
        [
          makeWire('w1', [[22, 8], [22, 4], [14, 4]]),
          makeWire('w2', [[18, 6], [18, 4], [14, 4]]),
          makeWire('w3', [[14, 12], [14, 10]]),
          makeWire('w4', [[18, 10], [14, 10]]),
          makeWire('w5', [[6, 10], [6, 12], [11, 12]]),
          makeWire('w6', [[6, 14], [14, 14], [22, 14], [22, 12]]),
          makeWire('w7', [[14, 14], [14, 16]]),
        ],
        [
          {
            id: 'sc-mos-l1',
            title: 'L1 (Corriente Carga Inductiva)',
            componentId: 'l1',
            showVoltage: true,
            showCurrent: true,
            xyMode: false,
            autoScale: true,
            vScale: 10,
            iScale: 1,
            timeWindowMs: 10,
          },
          {
            id: 'sc-mos-q1',
            title: 'Q1 (Vds / Ids MOSFET)',
            componentId: 'q1',
            showVoltage: true,
            showCurrent: true,
            xyMode: false,
            autoScale: true,
            vScale: 10,
            iScale: 1,
            timeWindowMs: 10,
          },
        ]
      ),
  },

  // 6. Medio puente con 2 IGBT + diodos antiparalelo + carga RL, PWM 5kHz 50% (Prueba de aceptación 6)
  {
    id: 'igbt_half_bridge',
    name: '6. Medio Puente IGBT 5 kHz + Carga RL',
    category: 'Semiconductores y Potencia',
    description: 'Módulo medio puente IGBT (2 IGBT + 2 diodos antiparalelo), bus 100V, PWM 5 kHz al 50% con tiempo muerto.',
    dt: 4e-6,
    stepsPerFrame: 20,
    build: () =>
      buildProject(
        'Medio Puente IGBT — PWM 5 kHz con Tiempo Muerto',
        [
          makeComp('vdc', 'vsrc_dc', 'VBUS', 11, 4, { voltage: 100 }),
          makeComp('hb1', 'igbt_half_bridge_mod', 'M1', 15, 11, { vth: 5, vcesat: 1.5, ron: 0.03 }),
          makeComp('pwm_h', 'vsrc_pwm', 'PWM_H', 7, 9, { frequency: 5000, duty: 0.5, vHigh: 15, vLow: 0, phase: 0, deadTime: 4e-6 }),
          makeComp('pwm_l', 'vsrc_pwm', 'PWM_L', 7, 15, { frequency: 5000, duty: 0.5, vHigh: 15, vLow: 0, phase: 180, deadTime: 4e-6 }),
          makeComp('l_load', 'ind_generic', 'L1', 21, 11, { inductance: 2e-3, seriesR: 0.05 }),
          makeComp('r_load', 'res_generic', 'R1', 26, 11, { resistance: 5 }),
          makeComp('gnd1', 'gnd', 'GND', 15, 18),
        ],
        [
          makeWire('w1', [[11, 2], [15, 2], [15, 8]]),
          makeWire('w2', [[11, 6], [11, 17], [15, 17]]),
          makeWire('w3', [[15, 14], [15, 18]]),
          makeWire('w4', [[7, 7], [12, 7], [12, 9]]),
          makeWire('w5', [[7, 11], [5, 11], [5, 17], [11, 17]]),
          makeWire('w6', [[7, 13], [12, 13]]),
          makeWire('w7', [[7, 17], [11, 17]]),
          makeWire('w8', [[18, 11], [19, 11]]),
          makeWire('w9', [[23, 11], [24, 11]]),
          makeWire('w10', [[28, 11], [28, 17], [15, 17]]),
        ],
        [
          {
            id: 'sc-hb-l1',
            title: 'L1 (Corriente Triangular RL)',
            componentId: 'l_load',
            showVoltage: false,
            showCurrent: true,
            xyMode: false,
            autoScale: true,
            vScale: 50,
            iScale: 2,
            timeWindowMs: 2,
          },
          {
            id: 'sc-hb-out',
            title: 'M1 (Voltaje Salida PWM)',
            componentId: 'hb1',
            showVoltage: true,
            showCurrent: false,
            xyMode: false,
            autoScale: true,
            vScale: 50,
            iScale: 5,
            timeWindowMs: 2,
          },
        ],
        [{ x: 15, y: 17 }]
      ),
  },

  // 7. Puente trifásico a IGBT con carga RL trifásica (Prueba de aceptación 7)
  {
    id: 'igbt_3phase_inverter',
    name: '7. Puente Trifásico IGBT + Carga RL Trifásica',
    category: 'Semiconductores y Potencia',
    description: 'Inversor trifásico 6-IGBT con modulación complementaria trifásica (120°) sobre carga RL en estrella.',
    dt: 50e-6,
    stepsPerFrame: 12,
    build: () =>
      buildProject(
        'Inversor Trifásico a IGBT — Carga RL',
        [
          makeComp('vdc', 'vsrc_dc', 'VBUS', 20, 4, { voltage: 300 }),
          makeComp('inv', 'igbt_3phase_mod', 'M1', 16, 12, { vth: 5, vcesat: 1.5, ron: 0.03 }),
          // 6 señales de compuerta trifásicas (60 Hz fundamental en 180° conducción / SPWM básico)
          makeComp('ghu', 'vsrc_pwm', 'GH_U', 6, 6, { frequency: 60, duty: 0.5, vHigh: 15, phase: 0, deadTime: 100e-6 }),
          makeComp('glu', 'vsrc_pwm', 'GL_U', 9, 8, { frequency: 60, duty: 0.5, vHigh: 15, phase: 180, deadTime: 100e-6 }),
          makeComp('ghv', 'vsrc_pwm', 'GH_V', 6, 11, { frequency: 60, duty: 0.5, vHigh: 15, phase: 120, deadTime: 100e-6 }),
          makeComp('glv', 'vsrc_pwm', 'GL_V', 9, 13, { frequency: 60, duty: 0.5, vHigh: 15, phase: 300, deadTime: 100e-6 }),
          makeComp('ghw', 'vsrc_pwm', 'GH_W', 6, 16, { frequency: 60, duty: 0.5, vHigh: 15, phase: 240, deadTime: 100e-6 }),
          makeComp('glw', 'vsrc_pwm', 'GL_W', 9, 18, { frequency: 60, duty: 0.5, vHigh: 15, phase: 60, deadTime: 100e-6 }),
          // Carga RL trifásica en estrella
          makeComp('lu', 'ind_generic', 'LU', 23, 10, { inductance: 40e-3, seriesR: 0.5 }),
          makeComp('ru', 'res_generic', 'RU', 28, 10, { resistance: 15 }),
          makeComp('lv', 'ind_generic', 'LV', 23, 12, { inductance: 40e-3, seriesR: 0.5 }),
          makeComp('rv', 'res_generic', 'RV', 28, 12, { resistance: 15 }),
          makeComp('lw', 'ind_generic', 'LW', 23, 14, { inductance: 40e-3, seriesR: 0.5 }),
          makeComp('rw', 'res_generic', 'RW', 28, 14, { resistance: 15 }),
          makeComp('gnd1', 'gnd', 'GND', 16, 21),
        ],
        [
          // Bus DC
          makeWire('w_dc1', [[20, 2], [16, 2], [16, 8]]),
          makeWire('w_dc2', [[20, 6], [20, 7], [14, 7], [14, 17], [16, 17]]),
          makeWire('w_dc3', [[16, 16], [16, 21]]),
          // Compuertas U, V, W (evitando cruzar otros pines)
          makeWire('w_ghu', [[6, 4], [12, 4], [12, 9]]),
          makeWire('w_glu', [[9, 6], [11, 6], [11, 10], [12, 10]]),
          makeWire('w_ghv', [[6, 9], [10, 9], [10, 11], [12, 11]]),
          makeWire('w_glv', [[9, 11], [9, 12], [12, 12]]),
          makeWire('w_ghw', [[6, 14], [11, 14], [11, 13], [12, 13]]),
          makeWire('w_glw', [[9, 16], [12, 16], [12, 14]]),
          // Retornos GND de las fuentes PWM
          makeWire('w_gnd_pwm1', [[6, 8], [4, 8], [4, 20], [16, 20]]),
          makeWire('w_gnd_pwm2', [[9, 10], [8, 10], [8, 20]]),
          makeWire('w_gnd_pwm3', [[6, 13], [4, 13]]),
          makeWire('w_gnd_pwm4', [[9, 15], [8, 15]]),
          makeWire('w_gnd_pwm5', [[6, 18], [4, 18]]),
          makeWire('w_gnd_pwm6', [[9, 20], [16, 20]]),
          // Fases U, V, W -> L -> R -> Neutro estrella
          makeWire('w_u1', [[20, 10], [21, 10]]),
          makeWire('w_u2', [[25, 10], [26, 10]]),
          makeWire('w_v1', [[20, 12], [21, 12]]),
          makeWire('w_v2', [[25, 12], [26, 12]]),
          makeWire('w_w1', [[20, 14], [21, 14]]),
          makeWire('w_w2', [[25, 14], [26, 14]]),
          makeWire('w_star', [[30, 10], [30, 14]]),
        ],
        [
          {
            id: 'sc-3ph-u',
            title: 'LU (Corriente Fase U)',
            componentId: 'lu',
            showVoltage: false,
            showCurrent: true,
            xyMode: false,
            autoScale: true,
            vScale: 100,
            iScale: 5,
            timeWindowMs: 40,
          },
          {
            id: 'sc-3ph-v',
            title: 'LV (Corriente Fase V)',
            componentId: 'lv',
            showVoltage: false,
            showCurrent: true,
            xyMode: false,
            autoScale: true,
            vScale: 100,
            iScale: 5,
            timeWindowMs: 40,
          },
          {
            id: 'sc-3ph-w',
            title: 'LW (Corriente Fase W)',
            componentId: 'lw',
            showVoltage: false,
            showCurrent: true,
            xyMode: false,
            autoScale: true,
            vScale: 100,
            iScale: 5,
            timeWindowMs: 40,
          },
        ]
      ),
  },

  // 8. Circuito digital: Contador 4 bits + Display 7 segmentos (Prueba de aceptación 8)
  {
    id: 'digital_counter_7seg',
    name: '8. Contador Digital 4 Bits + Display 7 Segmentos',
    category: 'Digital',
    description: 'Reloj digital alimentando un contador binario 4 bits conectado a un display de 7 segmentos.',
    dt: 5e-3,
    stepsPerFrame: 4,
    build: () =>
      buildProject(
        'Contador Digital 4 Bits + 7 Segmentos',
        [
          makeComp('clk1', 'clk_digital', 'CLK1', 7, 9, { frequency: 2, vHigh: 5 }),
          makeComp('rst1', 'logic_input', 'RST', 7, 11, { state: false, vHigh: 5 }),
          makeComp('cnt1', 'counter_4bit', 'U1', 13, 10, { modulo: 16, vHigh: 5 }),
          makeComp('disp1', 'seven_seg_bcd', 'DS1', 21, 10),
          makeComp('gnd1', 'gnd', 'GND', 7, 14),
        ],
        [
          makeWire('w_clk', [[8, 9], [11, 9]]),
          makeWire('w_rst', [[8, 11], [11, 11]]),
          makeWire('w_q0', [[15, 8], [19, 8]]),
          makeWire('w_q1', [[15, 9], [19, 9]]),
          makeWire('w_q2', [[15, 11], [19, 11]]),
          makeWire('w_q3', [[15, 12], [19, 12]]),
        ],
        [
          {
            id: 'sc-cnt-q0',
            title: 'U1 (Salida Q0)',
            componentId: 'cnt1',
            showVoltage: true,
            showCurrent: false,
            xyMode: false,
            autoScale: true,
            vScale: 2,
            iScale: 0.01,
            timeWindowMs: 2000,
          },
        ]
      ),
  },

  // 9–26: Más circuitos de ejemplo prácticos
  {
    id: 'ohms_law',
    name: '9. Ley de Ohm con Voltímetro y Amperímetro',
    category: 'Básicos',
    description: 'Fuente 12V con resistencia 1kΩ, amperímetro serie y voltímetro paralelo.',
    dt: 100e-6,
    stepsPerFrame: 10,
    build: () =>
      buildProject(
        'Ley de Ohm',
        [
          makeComp('v1', 'vsrc_dc', 'V1', 6, 10, { voltage: 12 }),
          makeComp('am1', 'inst_ammeter', 'AM1', 11, 8),
          makeComp('r1', 'res_generic', 'R1', 16, 10, { resistance: 1000 }, 90),
          makeComp('vm1', 'inst_voltmeter', 'VM1', 21, 10, {}, 90),
          makeComp('gnd1', 'gnd', 'GND', 6, 13),
        ],
        [
          makeWire('w1', [[6, 8], [9, 8]]),
          makeWire('w2', [[13, 8], [16, 8], [21, 8]]),
          makeWire('w3', [[21, 12], [16, 12], [6, 12], [6, 13]]),
        ]
      ),
  },
  {
    id: 'led_switch',
    name: '10. LED con Interruptor Operable en Vivo',
    category: 'Básicos',
    description: 'Haz clic sobre S1 durante la simulación para encender o apagar el LED.',
    dt: 100e-6,
    stepsPerFrame: 10,
    build: () =>
      buildProject(
        'LED con Interruptor en Vivo',
        [
          makeComp('v1', 'vsrc_dc', 'V1', 6, 10, { voltage: 5 }),
          makeComp('s1', 'sw_spst', 'S1', 11, 8, { closed: true }),
          makeComp('r1', 'res_generic', 'R1', 16, 8, { resistance: 220 }),
          makeComp('d1', 'led_red', 'D1', 20, 10, {}, 90),
          makeComp('gnd1', 'gnd', 'GND', 6, 13),
        ],
        [
          makeWire('w1', [[6, 8], [9, 8]]),
          makeWire('w2', [[13, 8], [14, 8]]),
          makeWire('w3', [[18, 8], [20, 8]]),
          makeWire('w4', [[20, 12], [6, 12], [6, 13]]),
        ]
      ),
  },
  {
    id: 'rl_step',
    name: '11. Respuesta al Escalón RL',
    category: 'Básicos',
    description: 'Circuito RL serie (R=100Ω, L=10mH, τ = 0.1 ms).',
    dt: 5e-6,
    stepsPerFrame: 10,
    build: () =>
      buildProject(
        'Respuesta al Escalón RL',
        [
          makeComp('v1', 'vsrc_dc', 'V1', 6, 10, { voltage: 10 }),
          makeComp('r1', 'res_generic', 'R1', 11, 8, { resistance: 100 }),
          makeComp('l1', 'ind_generic', 'L1', 16, 10, { inductance: 10e-3 }, 90),
          makeComp('gnd1', 'gnd', 'GND', 6, 13),
        ],
        [
          makeWire('w1', [[6, 8], [9, 8]]),
          makeWire('w2', [[13, 8], [16, 8]]),
          makeWire('w3', [[16, 12], [6, 12], [6, 13]]),
        ],
        [
          {
            id: 'sc-rl',
            title: 'L1 (Corriente y Voltaje)',
            componentId: 'l1',
            showVoltage: true,
            showCurrent: true,
            xyMode: false,
            autoScale: true,
            vScale: 5,
            iScale: 0.05,
            timeWindowMs: 2,
          },
        ]
      ),
  },
  {
    id: 'half_wave_rectifier',
    name: '12. Rectificador de Media Onda',
    category: 'Rectificación y Fuentes',
    description: 'Diodo 1N4007 rectificando una señal AC 60 Hz sobre carga resistiva.',
    dt: 100e-6,
    stepsPerFrame: 10,
    build: () =>
      buildProject(
        'Rectificador de Media Onda',
        [
          makeComp('v1', 'vsrc_ac', 'V1', 6, 10, { amplitude: 15, frequency: 60 }),
          makeComp('d1', 'diode_1n4007', 'D1', 12, 8),
          makeComp('r1', 'res_generic', 'R1', 16, 10, { resistance: 1000 }, 90),
          makeComp('gnd1', 'gnd', 'GND', 6, 13),
        ],
        [
          makeWire('w1', [[6, 8], [10, 8]]),
          makeWire('w2', [[14, 8], [16, 8]]),
          makeWire('w3', [[16, 12], [6, 12], [6, 13]]),
        ],
        [
          {
            id: 'sc-hw',
            title: 'R1 (Media Onda)',
            componentId: 'r1',
            showVoltage: true,
            showCurrent: true,
            xyMode: false,
            autoScale: true,
            vScale: 5,
            iScale: 0.01,
            timeWindowMs: 40,
          },
        ]
      ),
  },
  {
    id: 'zener_regulator',
    name: '13. Regulador de Voltaje Zener 5.1V',
    category: 'Rectificación y Fuentes',
    description: 'Estabilización a 5.1 V mediante diodo Zener 1N4733A.',
    dt: 100e-6,
    stepsPerFrame: 10,
    build: () =>
      buildProject(
        'Regulador Zener 5.1V',
        [
          makeComp('v1', 'vsrc_dc', 'V1', 6, 10, { voltage: 12 }),
          makeComp('r1', 'res_generic', 'R1', 11, 8, { resistance: 220 }),
          makeComp('dz1', 'zener_5v1', 'DZ1', 15, 10, {}, 270),
          makeComp('r2', 'res_generic', 'R2', 20, 10, { resistance: 1000 }, 90),
          makeComp('gnd1', 'gnd', 'GND', 6, 13),
        ],
        [
          makeWire('w1', [[6, 8], [9, 8]]),
          makeWire('w2', [[13, 8], [15, 8], [20, 8]]),
          makeWire('w3', [[20, 12], [15, 12], [6, 12], [6, 13]]),
        ],
        [
          {
            id: 'sc-zener',
            title: 'R2 (Voltaje Regulado)',
            componentId: 'r2',
            showVoltage: true,
            showCurrent: false,
            xyMode: false,
            autoScale: true,
            vScale: 2,
            iScale: 0.01,
            timeWindowMs: 10,
          },
        ]
      ),
  },
  {
    id: 'linear_reg_7805',
    name: '14. Fuente Regulada +5V con LM7805',
    category: 'Rectificación y Fuentes',
    description: 'Regulador lineal LM7805 con entrada de 12V y carga de 100Ω.',
    dt: 100e-6,
    stepsPerFrame: 10,
    build: () =>
      buildProject(
        'Fuente Regulada LM7805',
        [
          makeComp('v1', 'vsrc_dc', 'V1', 6, 10, { voltage: 12 }),
          makeComp('u1', 'reg_7805', 'U1', 13, 8),
          makeComp('r1', 'res_generic', 'R1', 19, 10, { resistance: 100 }, 90),
          makeComp('gnd1', 'gnd', 'GND', 13, 13),
        ],
        [
          makeWire('w1', [[6, 8], [11, 8]]),
          makeWire('w2', [[15, 8], [19, 8]]),
          makeWire('w3', [[6, 12], [13, 12], [19, 12]]),
          makeWire('w4', [[13, 10], [13, 13]]),
        ]
      ),
  },
  {
    id: 'rc_lowpass',
    name: '15. Filtro Pasabajos RC (fc ≈ 159 Hz)',
    category: 'Filtros y Analógicos',
    description: 'Filtro pasabajos RC con entrada senoidal de 500 Hz.',
    dt: 20e-6,
    stepsPerFrame: 15,
    build: () =>
      buildProject(
        'Filtro Pasabajos RC',
        [
          makeComp('v1', 'vsrc_ac', 'V1', 6, 10, { amplitude: 5, frequency: 500 }),
          makeComp('r1', 'res_generic', 'R1', 11, 8, { resistance: 1000 }),
          makeComp('c1', 'cap_ceramic', 'C1', 16, 10, { capacitance: 1e-6 }, 90),
          makeComp('gnd1', 'gnd', 'GND', 6, 13),
        ],
        [
          makeWire('w1', [[6, 8], [9, 8]]),
          makeWire('w2', [[13, 8], [16, 8]]),
          makeWire('w3', [[16, 12], [6, 12], [6, 13]]),
        ],
        [
          {
            id: 'sc-lpf',
            title: 'C1 (Salida Filtrada)',
            componentId: 'c1',
            showVoltage: true,
            showCurrent: false,
            xyMode: false,
            autoScale: true,
            vScale: 2,
            iScale: 0.01,
            timeWindowMs: 10,
          },
        ]
      ),
  },
  {
    id: 'rc_highpass',
    name: '16. Filtro Pasaaltos RC',
    category: 'Filtros y Analógicos',
    description: 'Filtro pasaaltos CR con señal cuadrada de 500 Hz.',
    dt: 20e-6,
    stepsPerFrame: 15,
    build: () =>
      buildProject(
        'Filtro Pasaaltos RC',
        [
          makeComp('v1', 'vsrc_ac', 'V1', 6, 10, { amplitude: 5, frequency: 500, waveform: 'square' }),
          makeComp('c1', 'cap_ceramic', 'C1', 11, 8, { capacitance: 1e-6 }),
          makeComp('r1', 'res_generic', 'R1', 16, 10, { resistance: 1000 }, 90),
          makeComp('gnd1', 'gnd', 'GND', 6, 13),
        ],
        [
          makeWire('w1', [[6, 8], [9, 8]]),
          makeWire('w2', [[13, 8], [16, 8]]),
          makeWire('w3', [[16, 12], [6, 12], [6, 13]]),
        ],
        [
          {
            id: 'sc-hpf',
            title: 'R1 (Salida Pasaaltos)',
            componentId: 'r1',
            showVoltage: true,
            showCurrent: false,
            xyMode: false,
            autoScale: true,
            vScale: 5,
            iScale: 0.01,
            timeWindowMs: 10,
          },
        ]
      ),
  },
  {
    id: 'opamp_inverting',
    name: '17. Amplificador Inversor con Op-Amp (G = -2)',
    category: 'Filtros y Analógicos',
    description: 'LM741 en configuración inversora con Rin=1kΩ y Rf=2kΩ.',
    dt: 50e-6,
    stepsPerFrame: 12,
    build: () =>
      buildProject(
        'Amplificador Inversor Op-Amp',
        [
          makeComp('v1', 'vsrc_ac', 'V1', 5, 11, { amplitude: 2, frequency: 100 }),
          makeComp('rin', 'res_generic', 'R1', 10, 11, { resistance: 1000 }),
          makeComp('rf', 'res_generic', 'R2', 15, 7, { resistance: 2000 }),
          makeComp('u1', 'opamp_lm741', 'U1', 15, 10),
          makeComp('rl', 'res_generic', 'RL', 20, 12, { resistance: 1000 }, 90),
          makeComp('gnd1', 'gnd', 'GND', 12, 14),
        ],
        [
          makeWire('w1', [[5, 9], [5, 11], [8, 11]]),
          makeWire('w2', [[12, 11], [13, 11]]),
          makeWire('w3', [[13, 11], [13, 7]]),
          makeWire('w4', [[17, 7], [17, 10], [20, 10]]),
          makeWire('w5', [[13, 9], [12, 9], [12, 14]]),
          makeWire('w6', [[5, 13], [12, 13], [20, 14]]),
        ],
        [
          {
            id: 'sc-inv-out',
            title: 'RL (Salida Invertida -4V pico)',
            componentId: 'rl',
            showVoltage: true,
            showCurrent: false,
            xyMode: false,
            autoScale: true,
            vScale: 2,
            iScale: 0.01,
            timeWindowMs: 25,
          },
        ]
      ),
  },
  {
    id: 'opamp_noninverting',
    name: '18. Amplificador No Inversor (G = 3)',
    category: 'Filtros y Analógicos',
    description: 'Op-Amp ideal con ganancia 1 + Rf/Rg = 3.',
    dt: 50e-6,
    stepsPerFrame: 12,
    build: () =>
      buildProject(
        'Amplificador No Inversor',
        [
          makeComp('v1', 'vsrc_ac', 'V1', 6, 10, { amplitude: 1.5, frequency: 100 }),
          makeComp('u1', 'opamp_ideal', 'U1', 14, 10),
          makeComp('rf', 'res_generic', 'R1', 14, 14, { resistance: 2000 }),
          makeComp('rg', 'res_generic', 'R2', 10, 16, { resistance: 1000 }, 90),
          makeComp('gnd1', 'gnd', 'GND', 6, 18),
        ],
        [
          makeWire('w1', [[6, 8], [6, 9], [12, 9]]),
          makeWire('w2', [[12, 11], [12, 14], [10, 14]]),
          makeWire('w3', [[16, 10], [16, 14]]),
          makeWire('w4', [[10, 18], [6, 18]]),
          makeWire('w5', [[6, 12], [6, 18]]),
        ],
        [
          {
            id: 'sc-noninv',
            title: 'U1 (Salida 4.5V pico)',
            componentId: 'u1',
            showVoltage: true,
            showCurrent: false,
            xyMode: false,
            autoScale: true,
            vScale: 2,
            iScale: 0.01,
            timeWindowMs: 25,
          },
        ]
      ),
  },
  {
    id: 'comparator_led',
    name: '19. Comparador LM393 con LED',
    category: 'Filtros y Analógicos',
    description: 'Comparador de cruce por cero accionando un LED verde.',
    dt: 100e-6,
    stepsPerFrame: 10,
    build: () =>
      buildProject(
        'Comparador LM393',
        [
          makeComp('v1', 'vsrc_ac', 'V1', 6, 10, { amplitude: 5, frequency: 5 }),
          makeComp('u1', 'comp_lm393', 'U1', 13, 10),
          makeComp('r1', 'res_generic', 'R1', 18, 10, { resistance: 220 }),
          makeComp('d1', 'led_green', 'D1', 22, 12, {}, 90),
          makeComp('gnd1', 'gnd', 'GND', 6, 15),
        ],
        [
          makeWire('w1', [[6, 8], [6, 9], [11, 9]]),
          makeWire('w2', [[11, 11], [11, 14], [6, 14], [6, 15]]),
          makeWire('w3', [[6, 12], [6, 14]]),
          makeWire('w4', [[15, 10], [16, 10]]),
          makeWire('w5', [[20, 10], [22, 10]]),
          makeWire('w6', [[22, 14], [11, 14]]),
        ]
      ),
  },
  {
    id: 'bjt_switch',
    name: '20. Transistor BJT 2N2222 como Interruptor',
    category: 'Semiconductores y Potencia',
    description: 'Conmutación de LED rojo usando un BJT NPN 2N2222A y pulsador.',
    dt: 100e-6,
    stepsPerFrame: 10,
    build: () =>
      buildProject(
        'BJT 2N2222 como Interruptor',
        [
          makeComp('v1', 'vsrc_dc', 'V1', 19, 10, { voltage: 9 }),
          makeComp('v2', 'vsrc_dc', 'V2', 5, 12, { voltage: 5 }),
          makeComp('s1', 'sw_spst', 'S1', 8, 10, { closed: true }),
          makeComp('rb', 'res_generic', 'RB', 11, 12, { resistance: 4700 }),
          makeComp('q1', 'bjt_2n2222', 'Q1', 15, 12),
          makeComp('rc', 'res_generic', 'RC', 16, 6, { resistance: 330 }, 90),
          makeComp('d1', 'led_red', 'D1', 16, 10, {}, 90),
          makeComp('gnd1', 'gnd', 'GND', 16, 16),
        ],
        [
          makeWire('w1', [[19, 8], [19, 4], [16, 4]]),
          makeWire('w2', [[5, 10], [6, 10]]),
          makeWire('w3', [[10, 10], [9, 12]]),
          makeWire('w4', [[13, 12], [13, 12]]),
          makeWire('w5', [[5, 14], [16, 14], [19, 14], [19, 12]]),
          makeWire('w6', [[16, 14], [16, 16]]),
        ]
      ),
  },
  {
    id: 'buck_converter',
    name: '21. Convertidor Buck DC-DC (24V → 12V)',
    category: 'Semiconductores y Potencia',
    description: 'Convertidor reductor síncrono/asíncrono con MOSFET, diodo Schottky, L y C.',
    dt: 4e-6,
    stepsPerFrame: 20,
    build: () =>
      buildProject(
        'Convertidor Buck DC-DC',
        [
          makeComp('vin', 'vsrc_dc', 'V1', 6, 10, { voltage: 24 }),
          makeComp('hb', 'igbt_half_bridge_mod', 'M1', 12, 10, { vth: 5, vcesat: 0.5, ron: 0.03 }),
          makeComp('pwm1', 'vsrc_pwm', 'PWM', 6, 15, { frequency: 5000, duty: 0.5, vHigh: 15 }),
          makeComp('l1', 'ind_generic', 'L1', 18, 10, { inductance: 2e-3, seriesR: 0.05 }),
          makeComp('c1', 'cap_elec', 'C1', 22, 12, { capacitance: 100e-6 }, 90),
          makeComp('r1', 'res_generic', 'R1', 26, 12, { resistance: 20 }, 90),
          makeComp('gnd1', 'gnd', 'GND', 12, 18),
        ],
        [
          makeWire('w1', [[6, 8], [6, 7], [12, 7]]),
          makeWire('w2', [[6, 12], [6, 17], [12, 17], [12, 18]]),
          makeWire('w3', [[12, 13], [12, 17]]),
          makeWire('w4', [[6, 13], [9, 13], [9, 8]]),
          makeWire('w5', [[9, 12], [9, 17]]),
          makeWire('w6', [[15, 10], [16, 10]]),
          makeWire('w7', [[20, 10], [22, 10], [26, 10]]),
          makeWire('w8', [[26, 14], [22, 14], [12, 14]]),
        ],
        [
          {
            id: 'sc-buck-vout',
            title: 'R1 (Voltaje Salida Buck)',
            componentId: 'r1',
            showVoltage: true,
            showCurrent: true,
            xyMode: false,
            autoScale: true,
            vScale: 5,
            iScale: 0.5,
            timeWindowMs: 5,
          },
        ]
      ),
  },
  {
    id: 'transformer_stepdown',
    name: '22. Transformador Reductor 120V → 12V',
    category: 'Semiconductores y Potencia',
    description: 'Transformador acoplado 10:1 alimentado a 120 Vrms / 60 Hz.',
    dt: 100e-6,
    stepsPerFrame: 10,
    build: () =>
      buildProject(
        'Transformador Reductor 120V a 12V',
        [
          makeComp('v1', 'vsrc_ac_120v60', 'V1', 6, 10),
          makeComp('t1', 'xfmr_stepdown_12v', 'T1', 13, 10, { ratio: 0.1 }),
          makeComp('r1', 'res_generic', 'R1', 19, 10, { resistance: 100 }, 90),
          makeComp('gnd1', 'gnd', 'GND1', 6, 13),
          makeComp('gnd2', 'gnd', 'GND2', 19, 13),
        ],
        [
          makeWire('w1', [[6, 8], [11, 8], [11, 9]]),
          makeWire('w2', [[6, 12], [11, 12], [11, 11]]),
          makeWire('w3', [[6, 12], [6, 13]]),
          makeWire('w4', [[15, 9], [19, 9], [19, 8]]),
          makeWire('w5', [[15, 11], [19, 11], [19, 12], [19, 13]]),
        ],
        [
          {
            id: 'sc-xfmr',
            title: 'R1 (Secundario 12Vrms)',
            componentId: 'r1',
            showVoltage: true,
            showCurrent: true,
            xyMode: false,
            autoScale: true,
            vScale: 10,
            iScale: 0.1,
            timeWindowMs: 40,
          },
        ]
      ),
  },
  {
    id: 'digital_gates_demo',
    name: '23. Compuertas Lógicas Interactivas (AND / XOR)',
    category: 'Digital',
    description: 'Haz clic en las entradas lógicas IN1/IN2 para probar las tablas de verdad.',
    dt: 1e-3,
    stepsPerFrame: 5,
    build: () =>
      buildProject(
        'Compuertas Lógicas AND y XOR',
        [
          makeComp('in1', 'logic_input', 'IN1', 7, 8, { state: true }),
          makeComp('in2', 'logic_input', 'IN2', 7, 12, { state: false }),
          makeComp('u1', 'gate_and', 'U1', 14, 8),
          makeComp('u2', 'gate_xor', 'U2', 14, 13),
          makeComp('lp1', 'logic_probe', 'LP1', 20, 8),
          makeComp('lp2', 'logic_probe', 'LP2', 20, 13),
          makeComp('gnd1', 'gnd', 'GND', 7, 16),
        ],
        [
          makeWire('w1', [[8, 8], [10, 8], [10, 7], [12, 7]]),
          makeWire('w2', [[10, 8], [10, 12], [12, 12]]),
          makeWire('w3', [[8, 12], [9, 12], [9, 9], [12, 9]]),
          makeWire('w4', [[9, 12], [9, 14], [12, 14]]),
          makeWire('w5', [[16, 8], [19, 8]]),
          makeWire('w6', [[16, 13], [19, 13]]),
        ]
      ),
  },
  {
    id: 'digital_ff_divider',
    name: '24. Divisor de Frecuencia por 2 (Flip-Flop D)',
    category: 'Digital',
    description: 'Flip-Flop D realimentado desde Q# hacia D dividiendo el reloj a la mitad.',
    dt: 2e-3,
    stepsPerFrame: 5,
    build: () =>
      buildProject(
        'Divisor de Frecuencia Flip-Flop D',
        [
          makeComp('clk1', 'clk_digital', 'CLK1', 7, 11, { frequency: 4 }),
          makeComp('u1', 'ff_d', 'U1', 14, 10),
          makeComp('lp1', 'logic_probe', 'LP1', 20, 9),
          makeComp('gnd1', 'gnd', 'GND', 7, 15),
        ],
        [
          makeWire('w1', [[8, 11], [12, 11]]),
          makeWire('w2', [[16, 9], [19, 9]]),
          makeWire('w3', [[16, 11], [17, 11], [17, 14], [11, 14], [11, 9], [12, 9]]),
        ],
        [
          {
            id: 'sc-ff',
            title: 'U1 (Salida Q dividida)',
            componentId: 'u1',
            showVoltage: true,
            showCurrent: false,
            xyMode: false,
            autoScale: true,
            vScale: 2,
            iScale: 0.01,
            timeWindowMs: 1000,
          },
        ]
      ),
  },
  {
    id: 'dc_motor_drive',
    name: '25. Arranque de Motor DC 12V',
    category: 'Electromecánicos y Motores',
    description: 'Motor DC con modelo electromecánico (R, L, Ke, Kt, J, B) y lectura de RPM en vivo.',
    dt: 200e-6,
    stepsPerFrame: 15,
    build: () =>
      buildProject(
        'Arranque de Motor DC 12V',
        [
          makeComp('v1', 'vsrc_dc', 'V1', 6, 10, { voltage: 12 }),
          makeComp('s1', 'sw_spst', 'S1', 11, 8, { closed: true }),
          makeComp('m1', 'motor_dc_12v', 'M1', 16, 10),
          makeComp('d1', 'diode_1n5408', 'D1', 21, 10, {}, 270),
          makeComp('gnd1', 'gnd', 'GND', 6, 13),
        ],
        [
          makeWire('w1', [[6, 8], [9, 8]]),
          makeWire('w2', [[13, 8], [16, 8], [21, 8]]),
          makeWire('w3', [[21, 12], [16, 12], [6, 12], [6, 13]]),
        ],
        [
          {
            id: 'sc-motor',
            title: 'M1 (Corriente de Armadura)',
            componentId: 'm1',
            showVoltage: true,
            showCurrent: true,
            xyMode: false,
            autoScale: true,
            vScale: 5,
            iScale: 2,
            timeWindowMs: 100,
          },
        ]
      ),
  },
  {
    id: 'relay_control',
    name: '26. Control de Lámpara con Relé 12V',
    category: 'Electromecánicos y Motores',
    description: 'Mando de baja corriente energizando bobina de relé que conmuta una lámpara.',
    dt: 200e-6,
    stepsPerFrame: 10,
    build: () =>
      buildProject(
        'Control de Lámpara con Relé 12V',
        [
          makeComp('v1', 'vsrc_dc', 'V1', 6, 10, { voltage: 12 }),
          makeComp('s1', 'sw_spst', 'S1', 9, 8, { closed: true }),
          makeComp('k1', 'relay_12v', 'K1', 14, 10),
          makeComp('h1', 'lamp_12v', 'H1', 21, 10, {}, 90),
          makeComp('gnd1', 'gnd', 'GND', 6, 14),
        ],
        [
          makeWire('w1', [[6, 8], [7, 8]]),
          makeWire('w2', [[11, 8], [11, 9], [12, 9]]),
          makeWire('w3', [[12, 11], [12, 13], [6, 13], [6, 14]]),
          makeWire('w4', [[6, 12], [6, 13]]),
          makeWire('w5', [[6, 8], [6, 6], [16, 6], [16, 8]]),
          makeWire('w6', [[16, 10], [21, 10], [21, 8]]),
          makeWire('w7', [[21, 12], [21, 13], [12, 13]]),
        ]
      ),
  },
  {
    id: 'industrial_temp_4_20ma',
    name: '27. Sensor de Temperatura Industrial 4–20 mA (-50 a 150 °C)',
    category: 'Sensores y Actuadores Industriales',
    description:
      'Transmisor de temperatura 2 hilos (-3B10, M12) alimentado a 24 VDC con entrada analógica PLC (shunt 250 Ω → 1–5 V). Ajusta la temperatura en vivo en el panel derecho.',
    dt: 200e-6,
    stepsPerFrame: 10,
    build: () =>
      buildProject(
        'Lazo Industrial 4–20 mA — Sensor de Temperatura (-3B10)',
        [
          makeComp('b10', 'sensor_temp_4_20ma', '-3B10', 12, 7, {
            value: 20,
            minVal: -50,
            maxVal: 150,
            iMin: 0.004,
            iMax: 0.02,
            vDrop: 8,
          }),
          makeComp('r_ai', 'res_generic', 'R_AI', 11, 13, { resistance: 250 }, 90),
          makeComp('a1', 'inst_ammeter', 'A1', 17, 16),
          makeComp('v24', 'vsrc_dc', 'V24', 24, 12, { voltage: 24 }),
          makeComp('gnd1', 'gnd', 'GND', 21, 17),
        ],
        [
          makeWire('w1', [[24, 10], [13, 10], [13, 9]]),
          makeWire('w2', [[11, 9], [11, 11]]),
          makeWire('w3', [[11, 15], [11, 16], [15, 16]]),
          makeWire('w4', [[19, 16], [24, 16], [24, 14]]),
          makeWire('w5', [[21, 16], [21, 17]]),
        ],
        [
          {
            id: 'sc-temp-loop',
            title: 'R_AI (Entrada PLC 250 Ω: 1–5 V / 4–20 mA)',
            componentId: 'r_ai',
            showVoltage: true,
            showCurrent: true,
            xyMode: false,
            autoScale: true,
            vScale: 2,
            iScale: 0.01,
            timeWindowMs: 50,
          },
        ]
      ),
  },
  {
    id: 'industrial_controller_4_20ma_prop',
    name: '28. Controlador Hidráulico 4–20 mA → Válvula Proporcional PWM + ON/OFF',
    category: 'Controladores Industriales y Móviles',
    description:
      'Controlador móvil SP-HYD-47 leyendo sensor 4–20 mA (-3B10) y comandando electroválvula ON/OFF (DO_ON) y válvula proporcional PWM con dither (PWM_P).',
    dt: 200e-6,
    stepsPerFrame: 12,
    build: () =>
      buildProject(
        'Controlador Hidráulico Móvil — Lazo 4–20 mA y Válvula Proporcional',
        [
          makeComp('v24', 'vsrc_dc', 'V24', 5, 11, { voltage: 24 }),
          makeComp('gnd1', 'gnd', 'GND', 5, 19),
          makeComp('b10', 'sensor_temp_4_20ma', '-3B10', 10, 6, {
            value: 50,
            minVal: -50,
            maxVal: 150,
            iMin: 0.004,
            iMax: 0.02,
            vDrop: 8,
          }),
          makeComp('a1', 'ctrl_mobile_hyd', 'A1', 18, 12, {
            controlSource: 'ai_ma',
            vRef: 10,
            pwmFreq: 160,
            iMinProp: 0.2,
            iMaxProp: 0.9,
            onThreshold: 0.5,
            offThreshold: 0.4,
            ditherFreq: 100,
            ditherAmp: 0.03,
          }),
          makeComp('y1', 'valve_onoff_24v', 'Y1', 30, 14),
          makeComp('y2', 'valve_prop_24v', 'Y2', 26, 17),
        ],
        [
          makeWire('w1', [[5, 9], [5, 4], [11, 4], [18, 4], [18, 7]]),
          makeWire('w2', [[11, 8], [11, 4]]),
          makeWire('w3', [[9, 8], [9, 9], [13, 9]]),
          makeWire('w4', [[23, 12], [30, 12]]),
          makeWire('w5', [[23, 15], [26, 15]]),
          makeWire('w6', [[5, 13], [5, 19], [18, 19], [26, 19], [30, 19]]),
          makeWire('w7', [[18, 17], [18, 19]]),
          makeWire('w8', [[30, 16], [30, 19]]),
        ],
        [
          {
            id: 'sc-prop-valve',
            title: 'Y2 (Válvula Proporcional PWM + Dither)',
            componentId: 'y2',
            showVoltage: true,
            showCurrent: true,
            xyMode: false,
            autoScale: true,
            vScale: 10,
            iScale: 0.5,
            timeWindowMs: 40,
          },
        ]
      ),
  },
  {
    id: 'industrial_ecm_multi_input',
    name: '29. ECM Maquinaria Pesada Multi-Entrada (0.2–4.8V / PWM / Frecuencia)',
    category: 'Controladores Industriales y Móviles',
    description:
      'Controlador SP-ECM-A4 con sensor de presión 0,2–4,8 V alimentado desde VREF, entrada PWM 500 Hz y entrada de frecuencia en Hz. Cambia la fuente de mando en vivo en el panel derecho.',
    dt: 50e-6,
    stepsPerFrame: 20,
    build: () =>
      buildProject(
        'ECM Maquinaria Pesada — Multi-Entrada (0.2–4.8 V / PWM / Hz)',
        [
          makeComp('v24', 'vsrc_dc', 'V24', 5, 12, { voltage: 24 }),
          makeComp('gnd1', 'gnd', 'GND', 5, 20),
          makeComp('b2', 'sensor_volt_02_48v', 'B2', 10, 7, {
            value: 150,
            minVal: 0,
            maxVal: 250,
            vMinOut: 0.2,
            vMaxOut: 4.8,
          }),
          makeComp('vpwm', 'vsrc_pwm', 'PWM_IN', 9, 13, {
            frequency: 500,
            duty: 0.6,
            vHigh: 8,
            vLow: 0,
          }),
          makeComp('vfrq', 'vsrc_pwm', 'FRQ_IN', 12, 16, {
            frequency: 400,
            duty: 0.5,
            vHigh: 5,
            vLow: 0,
          }),
          makeComp('a1', 'ctrl_heavy_ecm', 'A1', 20, 12, {
            controlSource: 'ai_v',
            vRef: 5,
            pwmFreq: 150,
            iMinProp: 0.2,
            iMaxProp: 0.9,
            freqMax: 1000,
            ditherFreq: 100,
            ditherAmp: 0.025,
          }),
          makeComp('y1', 'valve_prop_24v', 'Y1', 29, 17),
        ],
        [
          makeWire('w1', [[5, 10], [5, 3], [20, 3], [20, 7]]),
          makeWire('w2', [[25, 9], [27, 9], [27, 4], [10, 4], [10, 5]]),
          makeWire('w3', [[12, 7], [13, 7], [13, 11], [15, 11]]),
          makeWire('w4', [[9, 11], [11, 11], [11, 13], [15, 13]]),
          makeWire('w5', [[12, 14], [14, 14], [14, 15], [15, 15]]),
          makeWire('w6', [[25, 15], [29, 15]]),
          makeWire('w7', [[5, 14], [5, 20], [20, 20], [29, 20]]),
          makeWire('w8', [[10, 9], [7, 9], [7, 20], [5, 20]]),
          makeWire('w9', [[9, 15], [9, 20]]),
          makeWire('w10', [[12, 18], [12, 20]]),
          makeWire('w11', [[20, 17], [20, 20]]),
          makeWire('w12', [[29, 19], [29, 20]]),
        ],
        [
          {
            id: 'sc-ecm-prop',
            title: 'Y1 (Corriente Válvula Proporcional ECM)',
            componentId: 'y1',
            showVoltage: true,
            showCurrent: true,
            xyMode: false,
            autoScale: true,
            vScale: 10,
            iScale: 0.5,
            timeWindowMs: 40,
          },
        ]
      ),
  },
  {
    id: 'industrial_diagnostic_bench',
    name: '30. Banco de Sensores, Relés y Conversor 24V/12V',
    category: 'Controladores Industriales y Móviles',
    description:
      'Banco integrado de diagnóstico 24 VDC con sensor de presión 0–400 bar (4–20 mA), nivel combustible 0–10 V, proximidad inductiva PNP, termostato 92/87 °C, relé doble DPDT y conversor DC-DC 24 V/12 V.',
    dt: 50e-6,
    stepsPerFrame: 20,
    build: () =>
      buildProject(
        'Banco de Sensores, Relés y Conversor 24V / 12V',
        [
          makeComp('v24', 'vsrc_dc', 'V24', 4, 12, { voltage: 24 }),
          makeComp('gnd1', 'gnd', 'GND', 4, 22),
          makeComp('pt1', 'sensor_press_400bar', 'PT1', 12, 6, { value: 200, minVal: 0, maxVal: 400 }),
          makeComp('rsh', 'res_generic', 'R_SH', 11, 11, { resistance: 250 }, 90),
          makeComp('fl1', 'sensor_fuel_0_10v', 'LT1', 20, 7, { value: 50 }),
          makeComp('vm_fuel', 'inst_voltmeter', 'VM_F', 20, 13, {}, 90),
          makeComp('px1', 'sensor_prox_15mm', 'B_PX', 28, 7, { active: true }),
          makeComp('ts1', 'tsw_92_87c', 'TH1', 35, 7, { value: 95, closeAt: 92, openAt: 87 }),
          makeComp('k1', 'relay_dpdt_24v', 'K1', 31, 14, { coilR: 600, vPullIn: 16 }),
          makeComp('dc1', 'dcdc_24v_12v', 'A_DC', 14, 18, { vOut: 12, vMinIn: 18 }),
          makeComp('h12', 'lamp_12v', 'H12', 20, 18, { resistance: 24, vNominal: 12 }),
        ],
        [
          // Bus +24 V superior (y=3)
          makeWire('w_bus24', [[4, 10], [4, 3], [35, 3]]),
          makeWire('w_gnd_bus', [[4, 14], [4, 22], [35, 22]]),
          // PT1 0-400 bar: Pin1(13,8) a +24V, Pin2(11,8) a R_SH(11,9)->(11,13)->GND
          makeWire('w_pt1_p', [[13, 8], [14, 8], [14, 3]]),
          makeWire('w_pt1_m', [[11, 8], [11, 9]]),
          makeWire('w_rsh_g', [[11, 13], [11, 22]]),
          // LT1 Combustible: Pin1(20,5) a +24V, Pin2(18,9) a GND, Pin3(20,9) a VM_F(20,11)-(20,15)->GND
          makeWire('w_fl_p', [[20, 5], [20, 3]]),
          makeWire('w_fl_g', [[18, 9], [17, 9], [17, 22]]),
          makeWire('w_fl_o', [[20, 9], [20, 11]]),
          makeWire('w_vm_g', [[20, 15], [20, 16], [17, 16]]),
          // Proximidad B_PX: Pin1(27,5) a +24V, Pin3(29,5) a GND, Pin4(28,9) a K1 bobina A1(28,13)
          makeWire('w_px_p', [[27, 5], [27, 3]]),
          makeWire('w_px_g', [[29, 5], [30, 5], [30, 22]]),
          makeWire('w_px_o', [[28, 9], [28, 13]]),
          // Termostato TH1: Pin1(35,5) a +24V, Pin2(35,9) a K1 A2/referencia
          makeWire('w_k1_a2', [[28, 15], [28, 22]]),
          makeWire('w_th_p', [[35, 5], [35, 3]]),
          makeWire('w_th_c', [[35, 9], [35, 14], [32, 14]]),
          makeWire('w_th_g', [[32, 12], [32, 22]]),
          // Conversor DC-DC 24V/12V: 24V+(12,17), 24V-(12,19), 12V+(16,17)->H12(18,18), 12V-(16,19)->H12(22,18)
          makeWire('w_dc_vp', [[12, 17], [9, 17], [9, 3]]),
          makeWire('w_dc_vn', [[12, 19], [9, 19], [9, 22]]),
          makeWire('w_dc_12p', [[16, 17], [18, 17], [18, 18]]),
          makeWire('w_dc_12n', [[16, 19], [16, 20], [22, 20], [22, 18]]),
        ],
        [
          {
            id: 'sc-bench-fuel',
            title: 'LT1 Nivel Combustible (0–10 V)',
            componentId: 'fl1',
            showVoltage: true,
            showCurrent: false,
            xyMode: false,
            autoScale: true,
            vScale: 5,
            iScale: 0.05,
            timeWindowMs: 40,
          },
          {
            id: 'sc-bench-dcdc',
            title: 'H12 Carga 12 V desde Conversor DC-DC',
            componentId: 'h12',
            showVoltage: true,
            showCurrent: true,
            xyMode: false,
            autoScale: true,
            vScale: 5,
            iScale: 0.5,
            timeWindowMs: 40,
          },
        ]
      ),
  },

  // 31. PLC-400 (Perfil S7-400): Arranque/Paro + TON 2s en Ladder (KOP/LAD)
  {
    id: 'plc_s7_400_motor_ladder',
    name: '31. PLC-400 (Perfil S7-400): Arranque/Paro Motor en Ladder',
    category: 'Controladores y PLCs Industriales',
    description:
      'PLC modular perfil S7-400 alimentado a 24 VDC con pulsadores en I0.0/I0.1 y lógica Ladder (enclavamiento Q0.0 + TON 2s hacia Q0.1).',
    dt: 500e-6,
    stepsPerFrame: 20,
    build: () =>
      buildProject(
        'PLC-400 (Perfil S7-400) — Arranque / Paro en Ladder',
        [
          makeComp('v24', 'vsrc_dc', 'V24', 4, 14, { voltage: 24 }),
          makeComp('gnd1', 'gnd', 'GND', 4, 24),
          makeComp('pb_start', 'pushbutton_no', 'S_MARCHA', 8, 7, { closed: false }),
          makeComp('pb_stop', 'pushbutton_no', 'S_PARO', 8, 9, { closed: false }),
          makeComp('plc1', 'plc_s7_400', 'PLC1', 18, 12, {
            execMode: 'web_ladder',
            cpuRun: true,
            scanTimeMs: 10,
          }),
          makeComp('r_motor', 'res_generic', 'KM_MOTOR', 28, 10, { resistance: 48 }, 90),
          makeComp('r_alarm', 'res_generic', 'H_AUX', 32, 12, { resistance: 120 }, 90),
        ],
        [
          makeWire('w_p24', [[4, 12], [4, 2], [18, 2], [18, 3]]),
          makeWire('w_gnd', [[4, 16], [4, 24], [18, 24], [18, 21]]),
          makeWire('w_pb1_a', [[4, 7], [6, 7]]),
          makeWire('w_pb1_b', [[10, 7], [12, 7]]),
          makeWire('w_pb2_a', [[4, 9], [6, 9]]),
          makeWire('w_pb2_b', [[10, 9], [12, 9]]),
          makeWire('w_q0', [[24, 8], [28, 8]]),
          makeWire('w_q0_g', [[28, 12], [28, 24], [18, 24]]),
          makeWire('w_q1', [[24, 10], [32, 10]]),
          makeWire('w_q1_g', [[32, 14], [32, 24], [28, 24]]),
        ],
        [
          {
            id: 'sc-plc400-q0',
            title: 'Q0.0 Salida Motor PLC-400',
            componentId: 'r_motor',
            showVoltage: true,
            showCurrent: true,
            xyMode: false,
            autoScale: true,
            vScale: 10,
            iScale: 0.5,
            timeWindowMs: 200,
          },
        ]
      ),
  },

  // 32. PLC-1500 (Perfil S7-1500): Lazo 4-20 mA + FC105 en SCL
  {
    id: 'plc_s7_1500_hyd_scl',
    name: '32. PLC-1500: Control Hidráulico 4–20 mA en SCL (FC105)',
    category: 'Controladores y PLCs Industriales',
    description:
      'PLC modular perfil S7-1500 leyendo transmisor PT-400BAR (4–20 mA) en IW64, escalando a 0..400 bar en SCL con FC105 y comandando Q0.0 + salida analógica QW80.',
    dt: 500e-6,
    stepsPerFrame: 20,
    build: () =>
      buildProject(
        'PLC-1500 — Control Analógico 4–20 mA en SCL',
        [
          makeComp('v24', 'vsrc_dc', 'V24', 4, 14, { voltage: 24 }),
          makeComp('gnd1', 'gnd', 'GND', 4, 24),
          makeComp('pt1', 'sensor_press_400bar', 'B1', 8, 10, { value: 220 }),
          makeComp('plc1', 'plc_s7_1500', 'PLC1', 18, 12, {
            execMode: 'web_scl',
            cpuRun: true,
            scanTimeMs: 10,
            plcScl:
              'MD0 := FC105(IN := IW64, LO_LIM := 0.0, HI_LIM := 400.0);\nQ0.0 := MD0 >= 150.0;\nQW80 := IW64;\nQW82 := IW64;',
          }),
          makeComp('r_sol', 'res_generic', 'Y_VALV', 28, 9, { resistance: 48 }, 90),
          makeComp('vm_ao', 'inst_voltmeter', 'VM_AO', 28, 17, {}, 90),
        ],
        [
          makeWire('w_p24', [[4, 12], [4, 2], [18, 2], [18, 3]]),
          makeWire('w_gnd', [[4, 16], [4, 24], [18, 24], [18, 21]]),
          makeWire('w_pt_p', [[9, 12], [9, 2]]),
          makeWire('w_pt_out', [[7, 12], [7, 15], [12, 15]]),
          makeWire('w_q0', [[24, 7], [28, 7]]),
          makeWire('w_q0_g', [[28, 11], [28, 24], [18, 24]]),
          makeWire('w_ao', [[24, 15], [28, 15]]),
          makeWire('w_ao_g', [[28, 19], [28, 24]]),
        ],
        [
          {
            id: 'sc-plc1500-ao',
            title: 'QW80 Salida Analógica 0–10 V',
            componentId: 'vm_ao',
            showVoltage: true,
            showCurrent: false,
            xyMode: false,
            autoScale: true,
            vScale: 5,
            iScale: 0.1,
            timeWindowMs: 200,
          },
        ]
      ),
  },

  // 33. Banco Online STEP 7 / TIA Portal (PLC-400 + Puente Local)
  {
    id: 'plc_s7_400_online_bridge',
    name: '33. PLC-400: Banco Online STEP 7 / TIA Portal',
    category: 'Controladores y PLCs Industriales',
    description:
      'Estación PLC-400 preconfigurada en modo Online Externo para conectar con `npm run bridge` (Simulador S7 de prueba, S7comm STEP 7/PLCSIM, Modbus TCP u OPC UA).',
    dt: 500e-6,
    stepsPerFrame: 20,
    build: () =>
      buildProject(
        'PLC-400 — Banco de Conexión Online STEP 7 / TIA Portal',
        [
          makeComp('v24', 'vsrc_dc', 'V24', 4, 14, { voltage: 24 }),
          makeComp('gnd1', 'gnd', 'GND', 4, 24),
          makeComp('pb_start', 'pushbutton_no', 'S_ON', 8, 7, { closed: false }),
          makeComp('pb_stop', 'pushbutton_no', 'S_OFF', 8, 9, { closed: false }),
          makeComp('pt1', 'sensor_press_400bar', 'B_P400', 8, 13, { value: 260 }),
          makeComp('plc1', 'plc_s7_400', 'PLC_ONLINE', 18, 12, {
            execMode: 'online_bridge',
            bridgeDriver: 'mock_s7',
            bridgeUrl: 'ws://127.0.0.1:8765',
            cpuRun: true,
            scanTimeMs: 10,
          }),
          makeComp('r_q0', 'res_generic', 'KM_Q0', 28, 10, { resistance: 48 }, 90),
          makeComp('r_q1', 'res_generic', 'ALM_Q1', 32, 12, { resistance: 120 }, 90),
        ],
        [
          makeWire('w_p24', [[4, 12], [4, 2], [18, 2], [18, 3]]),
          makeWire('w_gnd', [[4, 16], [4, 24], [18, 24], [18, 21]]),
          makeWire('w_pb1_a', [[4, 7], [6, 7]]),
          makeWire('w_pb1_b', [[10, 7], [12, 7]]),
          makeWire('w_pb2_a', [[4, 9], [6, 9]]),
          makeWire('w_pb2_b', [[10, 9], [12, 9]]),
          makeWire('w_pt_p', [[9, 15], [10, 15], [10, 2]]),
          makeWire('w_pt_out', [[7, 15], [12, 15]]),
          makeWire('w_q0', [[24, 8], [28, 8]]),
          makeWire('w_q0_g', [[28, 12], [28, 24], [18, 24]]),
          makeWire('w_q1', [[24, 10], [32, 10]]),
          makeWire('w_q1_g', [[32, 14], [32, 24], [28, 24]]),
        ],
        []
      ),
  },

  // 34. Arduino UNO R3: Potenciómetro ADC A0 -> PWM D9 + Blink D13
  {
    id: 'mcu_arduino_uno_pwm_blink',
    name: '34. Arduino UNO R3: ADC (A0) → PWM (D9) + Blink (D13)',
    category: 'Microcontroladores y Placas Dev',
    description:
      'Arduino UNO R3 leyendo potenciómetro en A0 (10-bit), regulando ciclo PWM en D9 y parpadeando LED en D13 con Monitor Serie.',
    dt: 200e-6,
    stepsPerFrame: 25,
    build: () =>
      buildProject(
        'Arduino UNO R3 — Control PWM desde ADC A0 y Blink D13',
        [
          makeComp('pot1', 'pot_linear', 'RV1', 7, 9, { resistance: 10000, position: 0.6 }, 90),
          makeComp('gnd1', 'gnd', 'GND', 8, 14),
          makeComp('uno1', 'mcu_arduino_uno', 'U1', 16, 12, {
            usbPowered: true,
            pwmFreqHz: 500,
            mcuSketch:
              'void setup() {\n  Serial.begin(115200);\n  pinMode(D9, OUTPUT);\n  pinMode(D13, OUTPUT);\n}\n\nvoid loop() {\n  int adc = analogRead(A0);\n  int pwm = map(adc, 0, 1023, 0, 255);\n  analogWrite(D9, pwm);\n  digitalWrite(D13, HIGH);\n  Serial.print("A0=");\n  Serial.println(adc);\n  delay(10);\n  digitalWrite(D13, LOW);\n  delay(10);\n}',
          }),
          makeComp('r_pwm', 'res_generic', 'R_PWM', 24, 14, { resistance: 330 }),
          makeComp('r_led', 'res_generic', 'R_LED', 24, 18, { resistance: 330 }),
          makeComp('d_led', 'led_red', 'LED1', 28, 18, {}),
        ],
        [
          makeWire('w_5v', [[7, 7], [11, 7]]),
          makeWire('w_pot_g', [[7, 11], [8, 11], [8, 8], [11, 8]]),
          makeWire('w_gnd', [[8, 11], [8, 14]]),
          makeWire('w_a0', [[9, 9], [11, 9]]),
          makeWire('w_d9', [[21, 14], [22, 14]]),
          makeWire('w_d13', [[21, 18], [22, 18]]),
          makeWire('w_rpwm_g', [[26, 14], [26, 16], [30, 16], [30, 21], [8, 21], [8, 14]]),
          makeWire('w_led_g', [[30, 18], [30, 21]]),
        ],
        [
          {
            id: 'sc-uno-d9',
            title: 'U1 D9 (Salida PWM 500 Hz)',
            componentId: 'r_pwm',
            showVoltage: true,
            showCurrent: true,
            xyMode: false,
            autoScale: true,
            vScale: 2,
            iScale: 0.01,
            timeWindowMs: 10,
          },
          {
            id: 'sc-uno-d13',
            title: 'LED1 en D13 (Blink)',
            componentId: 'd_led',
            showVoltage: true,
            showCurrent: true,
            xyMode: false,
            autoScale: true,
            vScale: 2,
            iScale: 0.01,
            timeWindowMs: 50,
          },
        ]
      ),
  },

  // 35. ESP32-WROOM: ADC 12-bit + DAC GPIO25 + Monitor Serie
  {
    id: 'mcu_esp32_adc_dac',
    name: '35. ESP32-WROOM-32: ADC 12-bit + DAC (GPIO25) + LED GPIO2',
    category: 'Microcontroladores y Placas Dev',
    description:
      'ESP32-WROOM a 3,3 V leyendo potenciómetro en GPIO34 (0..4095), reproduciendo DAC analógico en GPIO25 y enviando telemetría serie.',
    dt: 200e-6,
    stepsPerFrame: 25,
    build: () =>
      buildProject(
        'ESP32-WROOM-32 — ADC 12-bit, DAC GPIO25 y Serie',
        [
          makeComp('pot1', 'pot_linear', 'RV1', 7, 10, { resistance: 10000, position: 0.5 }, 90),
          makeComp('gnd1', 'gnd', 'GND', 6, 15),
          makeComp('esp1', 'mcu_esp32', 'U_ESP', 16, 12, {
            usbPowered: true,
            mcuSketch:
              'void setup() {\n  Serial.begin(115200);\n  pinMode(GPIO2, OUTPUT);\n}\n\nvoid loop() {\n  int adc = analogRead(GPIO34);\n  int dac = map(adc, 0, 4095, 0, 255);\n  dacWrite(GPIO25, dac);\n  digitalWrite(GPIO2, adc > 2000 ? HIGH : LOW);\n  Serial.print("ESP32 ADC=");\n  Serial.println(adc);\n  delay(10);\n}',
          }),
          makeComp('r_dac', 'res_generic', 'R_DAC', 13, 18, { resistance: 2200 }, 90),
          makeComp('r_led', 'res_generic', 'R_LED', 24, 8, { resistance: 220 }),
          makeComp('d_led', 'led_blue', 'LED_IO2', 28, 8, {}),
        ],
        [
          makeWire('w_3v3', [[7, 8], [11, 8]]),
          makeWire('w_gnd_pot', [[7, 12], [6, 12], [6, 9], [11, 9]]),
          makeWire('w_gnd_sym', [[6, 12], [6, 15]]),
          makeWire('w_adc', [[9, 10], [11, 10]]),
          makeWire('w_dac', [[11, 14], [13, 14], [13, 16]]),
          makeWire('w_dac_g', [[13, 20], [6, 20], [6, 15]]),
          makeWire('w_io2', [[21, 8], [22, 8]]),
          makeWire('w_led_g', [[30, 8], [30, 20], [13, 20]]),
        ],
        [
          {
            id: 'sc-esp-dac',
            title: 'GPIO25 Salida DAC (0..3,3 V)',
            componentId: 'r_dac',
            showVoltage: true,
            showCurrent: false,
            xyMode: false,
            autoScale: true,
            vScale: 1,
            iScale: 0.005,
            timeWindowMs: 25,
          },
        ]
      ),
  },

  // 36. STM32F103 Blue Pill: Pulsador INPUT_PULLUP en PA0 -> LED en PC13
  {
    id: 'mcu_stm32_bluepill_pullup',
    name: '36. STM32F103 Blue Pill: Pulsador INPUT_PULLUP → LED PC13',
    category: 'Microcontroladores y Placas Dev',
    description:
      'STM32F103C8T6 Blue Pill a 3,3 V usando resistencia pull-up interna en PA0 y controlando carga LED en PC13.',
    dt: 200e-6,
    stepsPerFrame: 25,
    build: () =>
      buildProject(
        'STM32F103 Blue Pill — INPUT_PULLUP PA0 y Salida PC13',
        [
          makeComp('pb1', 'pushbutton_no', 'BTN_PA0', 7, 10, { closed: true }),
          makeComp('gnd1', 'gnd', 'GND', 5, 13),
          makeComp('stm1', 'mcu_stm32f103', 'U_STM', 16, 12, {
            usbPowered: true,
            mcuSketch:
              'void setup() {\n  pinMode(PA0, INPUT_PULLUP);\n  pinMode(PC13, OUTPUT);\n}\n\nvoid loop() {\n  int pressed = (digitalRead(PA0) == LOW);\n  digitalWrite(PC13, pressed ? HIGH : LOW);\n  delay(5);\n}',
          }),
          makeComp('r_pc13', 'res_generic', 'R_PC13', 24, 8, { resistance: 220 }),
          makeComp('d_pc13', 'led_green', 'LED_OK', 28, 8, {}),
        ],
        [
          makeWire('w_gnd_bus', [[5, 13], [5, 9], [11, 9]]),
          makeWire('w_pb_g', [[5, 10], [5, 13]]),
          makeWire('w_pa0', [[9, 10], [11, 10]]),
          makeWire('w_pc13', [[21, 8], [22, 8]]),
          makeWire('w_led_g', [[30, 8], [30, 19], [5, 19], [5, 13]]),
        ],
        []
      ),
  },
];
