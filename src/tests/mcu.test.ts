/**
 * Pruebas unitarias e integración eléctrica del ecosistema de Microcontroladores y Placas Dev:
 * - Catálogo completo de 18 placas (Arduino, ESP32/ESP8266, STM32, RP2040, AVR, PIC, 8051) y hojas de datos
 * - Compilador/intérprete Arduino C/C++ (#define, setup/loop, delay cooperativo secuencial, Serial, map)
 * - Física MNA con Arduino UNO (ADC A0, Blink D13, PWM D9), ESP32 (ADC 12-bit + DAC GPIO25) y STM32 (INPUT_PULLUP)
 * - Ejemplos #34–#36 cargando sin errores y coherencia de vista previa de símbolos
 */

import { describe, expect, it } from 'vitest';
import type { Sheet } from '../core/types';
import { CircuitSimulator } from '../engine/simulator';
import { EXAMPLE_CIRCUITS } from '../examples/examples';
import { getDatasheetForDefinition } from '../library/datasheets';
import { getDefinitionById } from '../library/registry';
import { MCU_BOARDS } from '../mcu/boards';
import { compileMcuSketch } from '../mcu/sketchParser';
import { drawComponentSymbol } from '../symbols/drawSymbol';

describe('Ecosistema de Microcontroladores y Placas Dev — CircuitMay', () => {
  it('1. Catálogo de 18 microcontroladores y placas sin placeholders duplicados y con hojas de datos', () => {
    expect(MCU_BOARDS).toHaveLength(18);
    const expectedIds = [
      'mcu_arduino_uno',
      'mcu_arduino_nano',
      'mcu_arduino_mega',
      'mcu_arduino_leonardo',
      'mcu_arduino_due',
      'mcu_arduino_pro_mini',
      'mcu_esp32',
      'mcu_esp32_s3',
      'mcu_esp32_c3',
      'mcu_esp8266',
      'mcu_stm32f103',
      'mcu_stm32f401',
      'mcu_stm32_nucleo_f446',
      'mcu_rp2040_pico',
      'mcu_attiny85',
      'mcu_atmega328',
      'mcu_pic16f877',
      'mcu_8051',
    ];

    for (const id of expectedIds) {
      const def = getDefinitionById(id);
      expect(def, `Falta definición ${id}`).toBeDefined();
      expect(def?.modelType).toBe('mcu_board');
      expect(def?.stage).toBeUndefined();
      const ds = getDatasheetForDefinition(def!);
      expect(ds.specs.length).toBeGreaterThanOrEqual(4);
      expect(ds.pins.length).toBeGreaterThanOrEqual(8);
    }
  });

  it('2. Compilador e intérprete Arduino C/C++ (#define, delay cooperativo y errores de sintaxis)', () => {
    const valid = compileMcuSketch(`
      #define LED_PIN D13
      void setup() {
        Serial.begin(115200);
        pinMode(LED_PIN, OUTPUT);
      }
      void loop() {
        digitalWrite(LED_PIN, HIGH);
        delay(5);
        digitalWrite(LED_PIN, LOW);
        delay(5);
      }
    `);
    expect(valid.errors).toHaveLength(0);
    expect(valid.program?.functions['setup']).toBeDefined();
    expect(valid.program?.functions['loop']).toBeDefined();

    const invalid = compileMcuSketch('void loop() { digitalWrite(D13, HIGH) }');
    expect(invalid.errors.length).toBeGreaterThan(0);
  });

  it('3. Simulación física MNA con Arduino UNO: Blink D13 con delay, ADC 10-bit A0 y PWM D9', () => {
    const sheet: Sheet = {
      id: 'suno',
      name: 'ArduinoTest',
      number: 1,
      components: [
        { id: 'pot', definitionId: 'pot_linear', refDes: 'RV1', x: 7, y: 9, rotation: 90 as const, mirrorX: false, mirrorY: false, params: { resistance: 10000, position: 0.5 } },
        { id: 'gnd', definitionId: 'gnd', refDes: 'GND', x: 8, y: 14, rotation: 0 as const, mirrorX: false, mirrorY: false, params: {} },
        {
          id: 'uno',
          definitionId: 'mcu_arduino_uno',
          refDes: 'U1',
          x: 16,
          y: 12,
          rotation: 0 as const,
          mirrorX: false,
          mirrorY: false,
          params: {
            usbPowered: true,
            pwmFreqHz: 500,
            mcuSketch: `
              void setup() {
                Serial.begin(115200);
                pinMode(D13, OUTPUT);
                pinMode(D9, OUTPUT);
              }
              void loop() {
                int adc = analogRead(A0);
                Serial.print("ADC=");
                Serial.println(adc);
                analogWrite(D9, map(adc, 0, 1023, 0, 255));
                digitalWrite(D13, HIGH);
                delay(10);
                digitalWrite(D13, LOW);
                delay(10);
              }
            `,
          },
        },
        { id: 'r13', definitionId: 'res_generic', refDes: 'R13', x: 24, y: 18, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { resistance: 1000 } },
      ],
      wires: [
        { id: 'w1', points: [{ x: 7, y: 7 }, { x: 11, y: 7 }] },
        { id: 'w2', points: [{ x: 7, y: 11 }, { x: 8, y: 11 }, { x: 8, y: 8 }, { x: 11, y: 8 }] },
        { id: 'w3', points: [{ x: 8, y: 11 }, { x: 8, y: 14 }] },
        { id: 'w4', points: [{ x: 9, y: 9 }, { x: 11, y: 9 }] },
        { id: 'w5', points: [{ x: 21, y: 18 }, { x: 22, y: 18 }] },
        { id: 'w6', points: [{ x: 26, y: 18 }, { x: 26, y: 21 }, { x: 8, y: 21 }, { x: 8, y: 14 }] },
      ],
      junctions: [],
      netLabels: [],
      texts: [],
      shapes: [],
    };

    const sim = new CircuitSimulator();
    expect(sim.loadCircuit(sheet, getDefinitionById)).toHaveLength(0);

    // En t = 4 ms (< 10 ms del primer delay), D13 debe estar HIGH (~4.88 V)
    let fr = sim.runTo(0.004, 200e-6);
    expect(fr.errors).toHaveLength(0);
    expect(fr.pinVoltages['r13'][0]).toBeGreaterThan(4.5);
    const pinSum = JSON.parse(String(fr.visualStates['uno']?.pinSummaryJson ?? '{}'));
    expect(pinSum['A0']?.adc).toBeGreaterThan(490);
    expect(pinSum['A0']?.adc).toBeLessThan(535);
    const logs = JSON.parse(String(fr.visualStates['uno']?.serialLogJson ?? '[]')) as string[];
    expect(logs.some((l) => l.startsWith('ADC='))).toBe(true);

    // En t = 14 ms (después del primer delay de 10 ms), D13 debe haber pasado a LOW (~0 V)
    fr = sim.runTo(0.014, 200e-6);
    expect(fr.pinVoltages['r13'][0]).toBeLessThan(0.2);
  });

  it('4. Simulación física MNA con ESP32 (ADC 12-bit + DAC GPIO25) y STM32 (INPUT_PULLUP)', () => {
    const exEsp = EXAMPLE_CIRCUITS.find((e) => e.id === 'mcu_esp32_adc_dac')!;
    const simEsp = new CircuitSimulator();
    expect(simEsp.loadCircuit(exEsp.build().sheets[0], getDefinitionById)).toHaveLength(0);
    const frEsp = simEsp.runTo(0.006, 200e-6);
    expect(frEsp.errors).toHaveLength(0);
    const espPins = JSON.parse(String(frEsp.visualStates['esp1']?.pinSummaryJson ?? '{}'));
    expect(espPins['GPIO34']?.adc).toBeGreaterThan(1950);
    expect(espPins['GPIO34']?.adc).toBeLessThan(2150);
    // DAC GPIO25 a ~50% de 3.3 V -> ~1.65 V sobre R_DAC
    expect(frEsp.pinVoltages['r_dac'][0]).toBeGreaterThan(1.45);
    expect(frEsp.pinVoltages['r_dac'][0]).toBeLessThan(1.85);

    const exStm = EXAMPLE_CIRCUITS.find((e) => e.id === 'mcu_stm32_bluepill_pullup')!;
    const simStm = new CircuitSimulator();
    expect(simStm.loadCircuit(exStm.build().sheets[0], getDefinitionById)).toHaveLength(0);
    let frStm = simStm.runTo(0.004, 200e-6);
    // Botón cerrado -> PA0 LOW -> PC13 HIGH -> LED encendido (> 2.5 V en R_PC13)
    expect(frStm.pinVoltages['r_pc13'][0]).toBeGreaterThan(2.5);

    // Abrir botón -> pull-up interno 30k lleva PA0 a ~3.3 V (HIGH) -> PC13 LOW
    simStm.updateLiveState('pb1', { closed: false });
    frStm = simStm.runTo(0.012, 200e-6);
    expect(frStm.pinVoltages['r_pc13'][0]).toBeLessThan(0.2);
  });

  it('5. Carga sin errores de ejemplos #34–#36 y coherencia de vista previa de símbolos MCU', () => {
    for (const exId of [
      'mcu_arduino_uno_pwm_blink',
      'mcu_esp32_adc_dac',
      'mcu_stm32_bluepill_pullup',
    ]) {
      const ex = EXAMPLE_CIRCUITS.find((e) => e.id === exId);
      expect(ex, `Falta ejemplo ${exId}`).toBeDefined();
      const sim = new CircuitSimulator();
      expect(sim.loadCircuit(ex!.build().sheets[0], getDefinitionById)).toHaveLength(0);
      const fr = sim.runTo(0.005, ex!.dt);
      expect(fr.errors).toHaveLength(0);
    }

    for (const defId of ['mcu_arduino_uno', 'mcu_esp32', 'mcu_stm32f103', 'mcu_rp2040_pico']) {
      const def = getDefinitionById(defId)!;
      const texts: string[] = [];
      const noop = () => {};
      const mockCtx = {
        save: noop, restore: noop, beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop,
        arc: noop, quadraticCurveTo: noop, bezierCurveTo: noop, stroke: noop, fill: noop,
        strokeRect: noop, fillRect: noop, setLineDash: noop,
        fillText: (t: string) => texts.push(String(t)),
        strokeStyle: '', fillStyle: '', lineWidth: 1, lineCap: 'round', lineJoin: 'round',
        font: '', textAlign: 'left', textBaseline: 'middle',
      } as unknown as CanvasRenderingContext2D;
      drawComponentSymbol(mockCtx, def, { standard: 'IEC', strokeColor: '#fff', unitPx: 10 });
      expect(texts.length).toBeGreaterThanOrEqual(8);
    }
  });
});
