/**
 * Pruebas de aceptación automáticas de la Etapa 1 (sección 4.9).
 * Verifica el motor MNA/NR, los modelos de potencia/digitales, la biblioteca (>=250),
 * los ejemplos (>=25) y la persistencia JSON round-trip.
 */

import { describe, expect, it } from 'vitest';
import {
  cloneDefaultControllerChannels,
  getControllerLayout,
  serializeControllerChannels,
  type ControllerIOChannel,
} from '../core/controllerLayout';
import { runERC } from '../core/erc';
import { getComponentPinPositions, mergeCollinearWire } from '../core/geometry';
import { extractNetlist } from '../core/netlist';
import { getDatasheetForDefinition, INDUSTRIAL_DATASHEETS } from '../library/datasheets';
import { deserializeProject, serializeProject } from '../core/serialization';
import type { Sheet } from '../core/types';
import { CircuitSimulator } from '../engine/simulator';
import { EXAMPLE_CIRCUITS } from '../examples/examples';
import { getAllDefinitions, getDefinitionById } from '../library/registry';
import { drawComponentSymbol } from '../symbols/drawSymbol';

function getExample(id: string) {
  const ex = EXAMPLE_CIRCUITS.find((e) => e.id === id);
  if (!ex) throw new Error(`Ejemplo no encontrado: ${id}`);
  return ex;
}

describe('Pruebas de aceptación — CircuitMay Etapa 1', () => {
  it('1. Circuito RC: R=1kΩ, C=1µF, escalón 5V → V_C(τ = 1ms) ≈ 3,16 V (±1%)', () => {
    const ex = getExample('rc_step');
    const proj = ex.build();
    const sim = new CircuitSimulator();
    sim.setConfig({ dt: 10e-6, integration: 'trapezoidal' });
    const errs = sim.loadCircuit(proj.sheets[0], getDefinitionById);
    expect(errs).toHaveLength(0);

    const frame = sim.runTo(1e-3, 10e-6);
    expect(frame.errors).toHaveLength(0);

    const vcPins = frame.pinVoltages['c1'];
    const vc = vcPins[0] - vcPins[1];
    const expected = 5 * (1 - Math.exp(-1)); // 3.1606 V
    expect(Math.abs(vc - expected) / expected).toBeLessThan(0.01);
  });

  it('2. RLC serie subamortiguado: frecuencia de oscilación coincide con 1/(2π√(LC)) (±1%)', () => {
    const ex = getExample('rlc_underdamped');
    const proj = ex.build();
    const sim = new CircuitSimulator();
    const dt = 2e-6;
    sim.setConfig({ dt, integration: 'trapezoidal' });
    sim.loadCircuit(proj.sheets[0], getDefinitionById);

    // L = 10 mH, C = 1 µF => f0 = 1/(2π√(1e-8)) = 1591.55 Hz, T0 ≈ 0.6283 ms
    // Con R = 10 Ω, fd = sqrt(w0^2 - alpha^2)/(2π) ≈ 1589.5 Hz
    const fExpected = 1 / (2 * Math.PI * Math.sqrt(10e-3 * 1e-6));

    // Detectar cruces ascendentes de V_C alrededor de su valor estacionario (10 V)
    const crossings: number[] = [];
    let prevV = 0;
    const totalSteps = Math.round(4e-3 / dt);
    for (let s = 0; s < totalSteps; s++) {
      sim.step(dt);
      const frame = sim.buildFrame();
      const vc = frame.pinVoltages['c1'][0] - frame.pinVoltages['c1'][1];
      if (prevV < 10 && vc >= 10) {
        // Interpolación lineal del instante exacto de cruce
        const frac = (10 - prevV) / Math.max(1e-9, vc - prevV);
        crossings.push(sim.getTime() - dt * (1 - frac));
      }
      prevV = vc;
    }

    expect(crossings.length).toBeGreaterThanOrEqual(4);
    const period = crossings[3] - crossings[2];
    const fMeasured = 1 / period;
    expect(Math.abs(fMeasured - fExpected) / fExpected).toBeLessThan(0.01);
  });

  it('3. Rectificador de onda completa 120Vrms/60Hz con puente de diodos y filtro RC', () => {
    const ex = getExample('full_wave_rectifier');
    const proj = ex.build();
    const sim = new CircuitSimulator();
    const dt = 100e-6;
    sim.setConfig({ dt, integration: 'trapezoidal' });
    const errs = sim.loadCircuit(proj.sheets[0], getDefinitionById);
    expect(errs).toHaveLength(0);

    // Correr 3 ciclos (50 ms) para llegar a estado estacionario
    sim.runTo(0.05, dt);

    // Medir mínimo y máximo en el siguiente ciclo (16.67 ms)
    let vMin = Infinity;
    let vMax = -Infinity;
    const steps = Math.round(0.017 / dt);
    for (let s = 0; s < steps; s++) {
      sim.step(dt);
      const fr = sim.buildFrame();
      const vOut = fr.pinVoltages['r1'][0] - fr.pinVoltages['r1'][1];
      if (vOut < vMin) vMin = vOut;
      if (vOut > vMax) vMax = vOut;
    }

    // 120 Vrms => Vp = 169.7 V; menos 2*Vf (~1.4 V) => ~168 V pico, con rizado positivo coherente
    expect(vMax).toBeGreaterThan(155);
    expect(vMax).toBeLessThan(172);
    expect(vMin).toBeGreaterThan(140);
    expect(vMax - vMin).toBeGreaterThan(0.5);
    expect(vMax - vMin).toBeLessThan(20);
  });

  it('4. Divisor de voltaje con potenciómetro operable en vivo', () => {
    const ex = getExample('pot_divider');
    const proj = ex.build();
    const sim = new CircuitSimulator();
    sim.loadCircuit(proj.sheets[0], getDefinitionById);

    // Posición 0.5 => V_wiper = 5 V
    sim.step(1e-4);
    let fr = sim.buildFrame();
    expect(fr.pinVoltages['rv1'][2]).toBeCloseTo(5.0, 1);

    // Cambiar cursor en vivo a 0.2 => V_wiper = 8 V (V1=10V en pin0, GND en pin1 => R_top=0.2*R, R_bot=0.8*R => 8V)
    sim.updateLiveState('rv1', { position: 0.2 });
    sim.step(1e-4);
    fr = sim.buildFrame();
    expect(fr.pinVoltages['rv1'][2]).toBeCloseTo(8.0, 1);

    // Cambiar cursor en vivo a 0.8 => V_wiper = 2 V
    sim.updateLiveState('rv1', { position: 0.8 });
    sim.step(1e-4);
    fr = sim.buildFrame();
    expect(fr.pinVoltages['rv1'][2]).toBeCloseTo(2.0, 1);
  });

  it('5. MOSFET como interruptor con carga inductiva y diodo de rueda libre', () => {
    const ex = getExample('mosfet_inductive');
    const proj = ex.build();
    const sim = new CircuitSimulator();
    const dt = 20e-6;
    sim.setConfig({ dt, integration: 'trapezoidal' });
    const errs = sim.loadCircuit(proj.sheets[0], getDefinitionById);
    expect(errs).toHaveLength(0);

    // PWM 500 Hz (T=2ms, ON 0..1ms, OFF 1..2ms). Ejecutar varios ciclos.
    let iPeak = 0;
    let vDrainMax = 0;
    const totalSteps = Math.round(6e-3 / dt);
    for (let s = 0; s < totalSteps; s++) {
      sim.step(dt);
      const fr = sim.buildFrame();
      const iL = fr.componentCurrents['l1'];
      const vDrain = fr.pinVoltages['q1'][1];
      if (iL > iPeak) iPeak = iL;
      if (vDrain > vDrainMax) vDrainMax = vDrain;
    }

    // Corriente inductiva debe crecer significativamente (~1–2.4 A)
    expect(iPeak).toBeGreaterThan(0.5);
    // El diodo de rueda libre limita el pico de voltaje en drenador cerca de Vbus + Vf (~25 V), sin explotar a kV
    expect(vDrainMax).toBeLessThan(35);
  });

  it('6. Medio puente con 2 IGBT + diodos antiparalelo + carga RL, PWM 5 kHz al 50% con tiempo muerto', () => {
    const ex = getExample('igbt_half_bridge');
    const proj = ex.build();
    const sim = new CircuitSimulator();
    const dt = 2e-6; // 100 muestras por periodo de 5 kHz (200 µs)
    sim.setConfig({ dt, integration: 'trapezoidal' });
    const errs = sim.loadCircuit(proj.sheets[0], getDefinitionById);
    expect(errs).toHaveLength(0);

    // Llegar a régimen estacionario (2 ms = 10 periodos de 5 kHz; tau = L/R = 2mH/5Ω = 0.4ms)
    sim.runTo(2e-3, dt);

    // Muestrear un periodo completo (200 µs)
    const samples: number[] = [];
    const stepsPerPeriod = Math.round(200e-6 / dt);
    for (let s = 0; s < stepsPerPeriod; s++) {
      sim.step(dt);
      const fr = sim.buildFrame();
      samples.push(fr.componentCurrents['l_load']);
    }

    const iMin = Math.min(...samples);
    const iMax = Math.max(...samples);
    const iAvg = samples.reduce((a, b) => a + b, 0) / samples.length;
    const ripple = iMax - iMin;

    // En medio puente 100V al 50% con R=5Ω, Vavg ≈ 50V => Iavg ≈ 9–10 A
    // Rizado teórico ΔI ≈ (Vbus/2)*(T/2)/L ≈ 50 * 100µs / 2mH ≈ 2.5 A (ajustado por Vce(sat) y tiempo muerto)
    expect(iAvg).toBeGreaterThan(7.0);
    expect(iAvg).toBeLessThan(11.5);
    expect(ripple).toBeGreaterThan(1.0);
    expect(ripple).toBeLessThan(3.5);
  });

  it('7. Puente trifásico a IGBT con carga RL trifásica: corrientes de fase equilibradas y senoidales', () => {
    const ex = getExample('igbt_3phase_inverter');
    const proj = ex.build();
    const sim = new CircuitSimulator();
    const dt = 50e-6;
    sim.setConfig({ dt, integration: 'trapezoidal' });
    const errs = sim.loadCircuit(proj.sheets[0], getDefinitionById);
    expect(errs).toHaveLength(0);

    // Estabilizar 2 ciclos de 60 Hz (33.3 ms)
    sim.runTo(0.034, dt);

    // Muestrear un ciclo completo de 60 Hz (16.67 ms)
    const steps = Math.round((1 / 60) / dt);
    let maxU = 0;
    let minU = 0;
    let maxV = 0;
    let maxW = 0;
    let maxKclSum = 0;

    for (let s = 0; s < steps; s++) {
      sim.step(dt);
      const fr = sim.buildFrame();
      const iu = fr.componentCurrents['lu'];
      const iv = fr.componentCurrents['lv'];
      const iw = fr.componentCurrents['lw'];
      if (iu > maxU) maxU = iu;
      if (iu < minU) minU = iu;
      if (iv > maxV) maxV = iv;
      if (iw > maxW) maxW = iw;
      const kcl = Math.abs(iu + iv + iw);
      if (kcl > maxKclSum) maxKclSum = kcl;
    }

    // Corrientes alternas simétricas en las 3 fases y suma en neutro estrella ≈ 0
    expect(maxU).toBeGreaterThan(3);
    expect(minU).toBeLessThan(-3);
    expect(Math.abs(maxU - maxV) / maxU).toBeLessThan(0.1);
    expect(Math.abs(maxU - maxW) / maxU).toBeLessThan(0.1);
    expect(maxKclSum).toBeLessThan(0.05);
  });

  it('8. Circuito digital: contador 4 bits con reloj y display de 7 segmentos', () => {
    const ex = getExample('digital_counter_7seg');
    const proj = ex.build();
    const sim = new CircuitSimulator();
    const dt = 5e-3;
    sim.loadCircuit(proj.sheets[0], getDefinitionById);

    // Reloj a 2 Hz => 2 flancos ascendentes por segundo. Avanzar 2.6 s => debe haber contado ~5
    const fr = sim.runTo(2.6, dt);
    expect(fr.errors).toHaveLength(0);
    const count = Number(fr.visualStates['cnt1']?.count ?? 0);
    const dispVal = Number(fr.visualStates['disp1']?.value ?? -1);
    expect(count).toBeGreaterThanOrEqual(4);
    expect(dispVal).toBe(count & 0xf);
  });

  it('9. Guardar y abrir proyecto (.circuitmay.json) round-trip idéntico', () => {
    const proj = getExample('igbt_half_bridge').build();
    const json = serializeProject(proj);
    const restored = deserializeProject(json);
    expect(restored).toEqual(proj);
  });

  it('10. Biblioteca >= 250 componentes, >= 25 circuitos de ejemplo y ERC operativo', () => {
    const defs = getAllDefinitions();
    expect(defs.length).toBeGreaterThanOrEqual(250);
    expect(EXAMPLE_CIRCUITS.length).toBeGreaterThanOrEqual(25);

    // Verificar que ERC detecta falta de tierra en un circuito sin GND
    const badProj = getExample('rc_step').build();
    badProj.sheets[0].components = badProj.sheets[0].components.filter(
      (c) => c.definitionId !== 'gnd'
    );
    const erc = runERC(badProj.sheets[0], getDefinitionById);
    expect(erc.some((m) => m.severity === 'error' && m.message.includes('tierra'))).toBe(true);

    // Verificar dirección física KCL de puntos de corriente en cables (RC escalón)
    const rcProj = getExample('rc_step').build();
    const sim = new CircuitSimulator();
    sim.loadCircuit(rcProj.sheets[0], getDefinitionById);
    sim.step(10e-6);
    const fr = sim.buildFrame();
    // w1 va de V1+ (6,8) -> R1.1 (10,8): corriente positiva (hacia la derecha)
    expect(fr.wireSegmentCurrents?.['w1']?.[0]).toBeGreaterThan(0.004);
    // w3 va de C1.2 (16,12) -> V1- (6,12): corriente positiva en dirección del cable (hacia la izquierda, retornando a V1-)
    expect(fr.wireSegmentCurrents?.['w3']?.[0]).toBeGreaterThan(0.004);
    // w4 va a GND stub (6,12)->(6,13): corriente nula (rama muerta de referencia)
    expect(Math.abs(fr.wireSegmentCurrents?.['w4']?.[0] ?? 0)).toBeLessThan(1e-5);
  });

  it('11. Sensor industrial de temperatura 2 hilos 4–20 mA (-50..150 °C): curva lineal y protección de lazo', () => {
    const def = getDefinitionById('sensor_temp_4_20ma');
    expect(def).toBeDefined();
    expect(def?.category).toBe('Sensores y Actuadores Industriales');

    const ex = getExample('industrial_temp_4_20ma');
    const proj = ex.build();
    const sim = new CircuitSimulator();
    const errs = sim.loadCircuit(proj.sheets[0], getDefinitionById);
    expect(errs).toHaveLength(0);

    // Verificar tabla exacta de calibración (-50 °C -> 4 mA hasta 150 °C -> 20 mA, 0.08 mA/°C)
    const table: [number, number][] = [
      [-50, 4.0],
      [-20, 6.4],
      [0, 8.0],
      [20, 9.6],
      [50, 12.0],
      [100, 16.0],
      [150, 20.0],
    ];

    for (const [tempC, expectedMa] of table) {
      sim.updateLiveState('b10', { value: tempC });
      sim.step(200e-6);
      const fr = sim.buildFrame();
      expect(fr.errors).toHaveLength(0);
      const loopMa = fr.componentCurrents['b10'] * 1000;
      const vShunt = fr.pinVoltages['r_ai'][0] - fr.pinVoltages['r_ai'][1];
      expect(loopMa).toBeCloseTo(expectedMa, 2);
      expect(vShunt).toBeCloseTo((expectedMa / 1000) * 250, 2);
      expect(fr.visualStates['b10']?.saturated).toBe(false);
    }

    // Sin alimentación (0 V): el transmisor de 2 hilos no debe inventar corriente
    const unpowered = ex.build();
    const v24 = unpowered.sheets[0].components.find((c) => c.id === 'v24');
    if (v24) v24.params.voltage = 0;
    const simOff = new CircuitSimulator();
    simOff.loadCircuit(unpowered.sheets[0], getDefinitionById);
    simOff.step(200e-6);
    const frOff = simOff.buildFrame();
    expect(Math.abs(frOff.componentCurrents['b10'])).toBeLessThan(1e-5);
    expect(frOff.visualStates['b10']?.saturated).toBe(true);
  });

  it('12. Controladores industriales (8 perfiles abiertos): lazo 4–20 mA -> DO ON/OFF + PWM proporcional con dither', () => {
    const expectedIds = [
      'ctrl_mobile_hyd',
      'ctrl_heavy_ecm',
      'ctrl_heavy_eng',
      'ctrl_rig_io',
      'ctrl_pump_epc',
      'ctrl_prop_bod',
      'ctrl_mining_50',
      'ctrl_compact_m12',
    ];
    for (const id of expectedIds) {
      const def = getDefinitionById(id);
      expect(def).toBeDefined();
      expect(def?.category).toBe('Controladores Industriales y Móviles');
    }

    const ex = getExample('industrial_controller_4_20ma_prop');
    const proj = ex.build();
    const sim = new CircuitSimulator();
    const dt = 200e-6;
    sim.setConfig({ dt, integration: 'trapezoidal' });
    const errs = sim.loadCircuit(proj.sheets[0], getDefinitionById);
    expect(errs).toHaveLength(0);

    // 1) A -50 °C (4 mA -> cmd = 0 %): DO_ON apagado, válvula proporcional cerrada (0 mA)
    sim.updateLiveState('b10', { value: -50 });
    let fr = sim.runTo(0.06, dt);
    expect(fr.errors).toHaveLength(0);
    expect(Number(fr.visualStates['a1']?.aiMa ?? 0)).toBeCloseTo(4.0, 1);
    expect(fr.visualStates['a1']?.doActive).toBe(false);
    expect(fr.visualStates['y1']?.open).toBe(false);
    expect(Number(fr.visualStates['y2']?.currentMa ?? 0)).toBeLessThan(20);

    // 2) A 20 °C (9.6 mA -> cmd = 35 % < 50 %): DO_ON sigue apagado, Y2 regula ~445 mA
    sim.updateLiveState('b10', { value: 20 });
    fr = sim.runTo(0.22, dt);
    expect(Number(fr.visualStates['a1']?.aiMa ?? 0)).toBeCloseTo(9.6, 1);
    expect(fr.visualStates['a1']?.doActive).toBe(false);
    const i20 = Number(fr.visualStates['y2']?.currentMa ?? 0);
    expect(i20).toBeGreaterThan(360);
    expect(i20).toBeLessThan(530);

    // 3) A 150 °C (20 mA -> cmd = 100 %): DO_ON encendido, Y1 abierta, Y2 regula ~900 mA
    sim.updateLiveState('b10', { value: 150 });
    fr = sim.runTo(0.42, dt);
    expect(Number(fr.visualStates['a1']?.aiMa ?? 0)).toBeCloseTo(20.0, 1);
    expect(fr.visualStates['a1']?.doActive).toBe(true);
    expect(fr.visualStates['y1']?.open).toBe(true);
    const i150 = Number(fr.visualStates['y2']?.currentMa ?? 0);
    expect(i150).toBeGreaterThan(780);
    expect(i150).toBeLessThan(1020);
    expect(Number(fr.visualStates['y2']?.openingPct ?? 0)).toBeGreaterThan(85);

    // 4) Histéresis ON/OFF: bajar a 40 °C (cmd = 45 % entre off=40% y on=50%) debe mantener DO_ON encendido
    sim.updateLiveState('b10', { value: 40 });
    fr = sim.runTo(0.50, dt);
    expect(fr.visualStates['a1']?.doActive).toBe(true);

    // 5) Sin alimentación (V24 = 0 V): pasa a estado seguro
    const unpowered = ex.build();
    const v24 = unpowered.sheets[0].components.find((c) => c.id === 'v24');
    if (v24) v24.params.voltage = 0;
    const simOff = new CircuitSimulator();
    simOff.loadCircuit(unpowered.sheets[0], getDefinitionById);
    const frOff = simOff.runTo(0.02, dt);
    expect(frOff.visualStates['a1']?.powered).toBe(false);
    expect(frOff.visualStates['a1']?.doActive).toBe(false);
    expect(Number(frOff.visualStates['y2']?.currentMa ?? 0)).toBeLessThan(5);
  });

  it('13. Controlador multi-entrada: 0.2–4.8 V, entrada PWM 500 Hz, entrada de frecuencia Hz y consigna manual', () => {
    const ex = getExample('industrial_ecm_multi_input');
    const proj = ex.build();
    const sim = new CircuitSimulator();
    const dt = 50e-6;
    sim.setConfig({ dt, integration: 'trapezoidal' });
    const errs = sim.loadCircuit(proj.sheets[0], getDefinitionById);
    expect(errs).toHaveLength(0);

    // 1) Modo AI_V (0.2–4.8 V): sensor B2 en 150/250 bar (60 % -> ~2.96 V) alimentado desde VREF=5V
    let fr = sim.runTo(0.18, dt);
    expect(fr.errors).toHaveLength(0);
    expect(fr.visualStates['b2']?.powered).toBe(true);
    expect(Number(fr.visualStates['a1']?.aiV ?? 0)).toBeCloseTo(2.96, 1);
    expect(Number(fr.visualStates['a1']?.activeCmd ?? 0)).toBeCloseTo(0.6, 1);
    const iAiV = Number(fr.visualStates['y1']?.currentMa ?? 0);
    expect(iAiV).toBeGreaterThan(520);
    expect(iAiV).toBeLessThan(720);

    // 2) Cambiar en vivo a entrada PWM (500 Hz, 60 % duty -> ~58 % normalizado en banda 5–95 %)
    sim.updateLiveState('a1', { controlSource: 'in_pwm' });
    fr = sim.runTo(0.32, dt);
    expect(Number(fr.visualStates['a1']?.inPwmDuty ?? 0)).toBeCloseTo(0.6, 1);
    expect(Number(fr.visualStates['a1']?.activeCmd ?? 0)).toBeGreaterThan(0.5);
    expect(Number(fr.visualStates['y1']?.currentMa ?? 0)).toBeGreaterThan(500);

    // 3) Cambiar en vivo a entrada de frecuencia (400 Hz / 1000 Hz max -> cmd = 0.40)
    sim.updateLiveState('a1', { controlSource: 'in_freq' });
    fr = sim.runTo(0.46, dt);
    expect(Number(fr.visualStates['a1']?.inFreqHz ?? 0)).toBeCloseTo(400, -1);
    expect(Number(fr.visualStates['a1']?.activeCmd ?? 0)).toBeCloseTo(0.4, 1);
    expect(Number(fr.visualStates['y1']?.currentMa ?? 0)).toBeGreaterThan(400);
    expect(Number(fr.visualStates['y1']?.currentMa ?? 0)).toBeLessThan(580);

    // 4) Cambiar en vivo a consigna manual 85 %
    sim.updateLiveState('a1', { controlSource: 'manual', manualCmd: 0.85 });
    fr = sim.runTo(0.60, dt);
    expect(Number(fr.visualStates['a1']?.activeCmd ?? 0)).toBeCloseTo(0.85, 2);
    expect(Number(fr.visualStates['y1']?.currentMa ?? 0)).toBeGreaterThan(700);
  });

  it('14. Controlador con entradas y salidas dinámicas adicionales (I/O configurables + serialización)', () => {
    const customChannels: ControllerIOChannel[] = [
      ...cloneDefaultControllerChannels(),
      { id: 'in_di_1', side: 'in', kind: 'di', label: 'DI_STOP' },
      { id: 'out_do_2', side: 'out', kind: 'do_onoff', label: 'DO_AUX', sourceId: 'in_di_1' },
      { id: 'out_pwm_2', side: 'out', kind: 'pwm_prop', label: 'PWM_P2', sourceId: 'global' },
    ];
    const ioConfig = serializeControllerChannels(customChannels);

    const layout = getControllerLayout({ ioConfig });
    // 5 entradas + 5 salidas + V+ + GND = 12 pines, todos en coordenadas enteras de rejilla
    expect(layout.inputs).toHaveLength(5);
    expect(layout.outputs).toHaveLength(5);
    expect(layout.pins).toHaveLength(12);
    for (const p of layout.pins) {
      expect(Number.isInteger(p.x)).toBe(true);
      expect(Number.isInteger(p.y)).toBe(true);
    }

    // Construir circuito mínimo con el controlador expandido: V24 -> V+ y DI_STOP, y validar DO_AUX ON + PWM_P2 activo
    const proj = getExample('industrial_controller_4_20ma_prop').build();
    const sheet = proj.sheets[0];
    const a1 = sheet.components.find((c) => c.id === 'a1')!;
    a1.params.ioConfig = ioConfig;
    a1.params.controlSource = 'manual';
    a1.params.manualCmd = 0.75;

    const a1Def = getDefinitionById(a1.definitionId)!;
    const pinPositions = getComponentPinPositions(a1, a1Def);
    expect(pinPositions).toHaveLength(12);

    // Conectar V+ (pin 0), GND (pin 1) y DI_STOP (pin 6 = 2 + 4) a 24 V
    const pVPlus = pinPositions[0];
    const pGnd = pinPositions[1];
    const pDi = pinPositions[2 + 4];
    const pDoAux = pinPositions[2 + 5 + 3];
    const pPwm2 = pinPositions[2 + 5 + 4];

    sheet.components = [
      { id: 'v24', definitionId: 'vsrc_dc', refDes: 'V24', x: 4, y: 12, rotation: 0, mirrorX: false, mirrorY: false, params: { voltage: 24 } },
      { id: 'gnd1', definitionId: 'gnd', refDes: 'GND', x: 4, y: 20, rotation: 0, mirrorX: false, mirrorY: false, params: {} },
      a1,
      { id: 'r_do2', definitionId: 'res_generic', refDes: 'R_DO2', x: Math.round(pDoAux.x + 5), y: Math.round(pDoAux.y + 2), rotation: 90, mirrorX: false, mirrorY: false, params: { resistance: 100 } },
      { id: 'y_p2', definitionId: 'valve_prop_24v', refDes: 'Y_P2', x: Math.round(pPwm2.x + 3), y: Math.round(pPwm2.y + 2), rotation: 0, mirrorX: false, mirrorY: false, params: { resistance: 14, inductance: 0.035, iMin: 0.2, iMax: 0.8 } },
    ];
    sheet.wires = [
      { id: 'w1', points: [{ x: 4, y: 10 }, { x: 4, y: pVPlus.y }, pVPlus] },
      { id: 'w2', points: [{ x: 4, y: 10 }, { x: 8, y: 10 }, { x: 8, y: pDi.y }, pDi] },
      { id: 'w3', points: [{ x: 4, y: 14 }, { x: 4, y: 20 }, { x: pGnd.x, y: 20 }, pGnd] },
      { id: 'w4', points: [pDoAux, { x: Math.round(pDoAux.x + 5), y: pDoAux.y }] },
      { id: 'w5', points: [{ x: Math.round(pDoAux.x + 5), y: Math.round(pDoAux.y + 4) }, { x: Math.round(pDoAux.x + 5), y: 20 }, { x: pGnd.x, y: 20 }] },
      { id: 'w6', points: [pPwm2, { x: Math.round(pPwm2.x + 3), y: pPwm2.y }] },
      { id: 'w7', points: [{ x: Math.round(pPwm2.x + 3), y: Math.round(pPwm2.y + 4) }, { x: Math.round(pPwm2.x + 3), y: 20 }, { x: pGnd.x, y: 20 }] },
    ];

    const sim = new CircuitSimulator();
    const dt = 200e-6;
    const errs = sim.loadCircuit(sheet, getDefinitionById);
    expect(errs).toHaveLength(0);

    const fr = sim.runTo(0.22, dt);
    expect(fr.errors).toHaveLength(0);
    // DI_STOP recibe 24 V -> DO_AUX (vinculado a in_di_1) debe encenderse y entregar ~24 V sobre R_DO2
    expect(fr.visualStates['a1']?.['do_out_do_2']).toBe(true);
    expect(fr.pinVoltages['r_do2'][0]).toBeGreaterThan(20);
    // PWM_P2 (vinculado a global = manual 75%) debe regular corriente en Y_P2
    expect(Number(fr.visualStates['y_p2']?.currentMa ?? 0)).toBeGreaterThan(550);

    // Verificar round-trip JSON preserva ioConfig
    const restored = deserializeProject(serializeProject(proj));
    const restoredA1 = restored.sheets[0].components.find((c) => c.id === 'a1')!;
    expect(getControllerLayout(restoredA1.params).pins).toHaveLength(12);
  });

  it('15. Instrumentos virtuales: Óhmetro, Frecuencímetro PWM, Vatímetro 4 pines y Voltímetro AC RMS', () => {
    const instIds = [
      'inst_oscilloscope',
      'inst_logic_analyzer',
      'inst_multimeter',
      'inst_voltmeter',
      'inst_voltmeter_ac',
      'inst_ammeter',
      'inst_ammeter_ac',
      'inst_wattmeter',
      'inst_ohmmeter',
      'inst_freq_counter',
      'inst_sig_gen',
      'inst_pwm_gen',
    ];
    for (const id of instIds) {
      expect(getDefinitionById(id)).toBeDefined();
    }

    // 1) Óhmetro midiendo resistencia de 2.2 kΩ
    const sheetOhm: Sheet = {
      id: 's1',
      name: 'Ohm',
      number: 1,
      components: [
        { id: 'om1', definitionId: 'inst_ohmmeter', refDes: 'OM1', x: 8, y: 6, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { testCurrent: 0.001 } },
        { id: 'r1', definitionId: 'res_generic', refDes: 'R1', x: 8, y: 10, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { resistance: 2200 } },
        { id: 'gnd1', definitionId: 'gnd', refDes: 'GND', x: 10, y: 12, rotation: 0 as const, mirrorX: false, mirrorY: false, params: {} },
      ],
      wires: [
        { id: 'w1', points: [{ x: 6, y: 6 }, { x: 6, y: 10 }] },
        { id: 'w2', points: [{ x: 10, y: 6 }, { x: 10, y: 10 }, { x: 10, y: 12 }] },
      ],
      junctions: [],
      netLabels: [],
      texts: [],
      shapes: [],
    };
    const simOhm = new CircuitSimulator();
    expect(simOhm.loadCircuit(sheetOhm, getDefinitionById)).toHaveLength(0);
    simOhm.step(1e-4);
    const frOhm = simOhm.buildFrame();
    expect(Number(frOhm.visualStates['om1']?.ohms ?? 0)).toBeCloseTo(2200, 0);

    // 2) Frecuencímetro midiendo señal PWM de 500 Hz al 40 % + Vatímetro 4 pines midiendo carga DC 12 V / 10 Ω = 14.4 W
    const sheetBench: Sheet = {
      id: 's2',
      name: 'Bench',
      number: 1,
      components: [
        { id: 'pg1', definitionId: 'inst_pwm_gen', refDes: 'PG1', x: 4, y: 8, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { frequency: 500, duty: 0.4, vHigh: 5, vLow: 0 } },
        { id: 'fc1', definitionId: 'inst_freq_counter', refDes: 'FC1', x: 10, y: 8, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { threshold: 2.5 } },
        { id: 'vdc', definitionId: 'vsrc_dc', refDes: 'V1', x: 4, y: 16, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { voltage: 12 } },
        { id: 'wm1', definitionId: 'inst_wattmeter', refDes: 'WM1', x: 10, y: 15, rotation: 0 as const, mirrorX: false, mirrorY: false, params: {} },
        { id: 'rl', definitionId: 'res_generic', refDes: 'RL', x: 16, y: 16, rotation: 90 as const, mirrorX: false, mirrorY: false, params: { resistance: 10 } },
        { id: 'gnd1', definitionId: 'gnd', refDes: 'GND', x: 4, y: 20, rotation: 0 as const, mirrorX: false, mirrorY: false, params: {} },
      ],
      wires: [
        { id: 'w1', points: [{ x: 4, y: 6 }, { x: 8, y: 6 }, { x: 8, y: 8 }] },
        { id: 'w2', points: [{ x: 12, y: 8 }, { x: 12, y: 10 }, { x: 4, y: 10 }] },
        { id: 'w3', points: [{ x: 4, y: 10 }, { x: 2, y: 10 }, { x: 2, y: 20 }, { x: 4, y: 20 }] },
        { id: 'w4', points: [{ x: 4, y: 14 }, { x: 8, y: 14 }] },
        { id: 'w5', points: [{ x: 8, y: 14 }, { x: 8, y: 16 }] },
        { id: 'w6', points: [{ x: 12, y: 14 }, { x: 16, y: 14 }] },
        { id: 'w7', points: [{ x: 16, y: 18 }, { x: 12, y: 18 }, { x: 12, y: 16 }] },
        { id: 'w8', points: [{ x: 12, y: 18 }, { x: 4, y: 18 }, { x: 4, y: 20 }] },
      ],
      junctions: [],
      netLabels: [],
      texts: [],
      shapes: [],
    };
    const simBench = new CircuitSimulator();
    expect(simBench.loadCircuit(sheetBench, getDefinitionById)).toHaveLength(0);
    const frBench = simBench.runTo(0.15, 50e-6);
    expect(frBench.errors).toHaveLength(0);
    expect(Number(frBench.visualStates['fc1']?.freqHz ?? 0)).toBeCloseTo(500, -1);
    expect(Number(frBench.visualStates['fc1']?.dutyPct ?? 0)).toBeGreaterThanOrEqual(36);
    expect(Number(frBench.visualStates['fc1']?.dutyPct ?? 0)).toBeLessThanOrEqual(44);
    expect(Number(frBench.visualStates['wm1']?.pAvg ?? 0)).toBeCloseTo(14.4, 0);

    // 3) Óhmetro (Voc = 2.5 V) sobre transmisor 4–20 mA sin alimentación: NO debe encender al sensor y debe marcar OL (-1)
    const sheetOhmSensor: Sheet = {
      id: 's3',
      name: 'OhmSensor',
      number: 1,
      components: [
        { id: 'b1', definitionId: 'sensor_temp_4_20ma', refDes: 'B1', x: 8, y: 6, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { value: 20, minVal: -50, maxVal: 150, iMin: 0.004, iMax: 0.02, vDrop: 8 } },
        { id: 'om2', definitionId: 'inst_ohmmeter', refDes: 'OM2', x: 8, y: 11, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { testCurrent: 0.001 } },
        { id: 'gnd1', definitionId: 'gnd', refDes: 'GND', x: 10, y: 13, rotation: 0 as const, mirrorX: false, mirrorY: false, params: {} },
      ],
      wires: [
        { id: 'w1', points: [{ x: 7, y: 8 }, { x: 6, y: 8 }, { x: 6, y: 11 }] },
        { id: 'w2', points: [{ x: 9, y: 8 }, { x: 10, y: 8 }, { x: 10, y: 11 }] },
        { id: 'w3', points: [{ x: 10, y: 11 }, { x: 10, y: 13 }] },
      ],
      junctions: [],
      netLabels: [],
      texts: [],
      shapes: [],
    };
    const simOhmS = new CircuitSimulator();
    expect(simOhmS.loadCircuit(sheetOhmSensor, getDefinitionById)).toHaveLength(0);
    simOhmS.step(1e-4);
    const frOhmS = simOhmS.buildFrame();
    expect(frOhmS.visualStates['b1']?.saturated).toBe(true);
    expect(Math.abs(frOhmS.componentCurrents['b1'])).toBeLessThan(1e-5);
    expect(frOhmS.visualStates['om2']?.ohms).toBe(-1); // OL
  });

  it('16. Sensores analógicos de presión 4–20 mA (0–400, 0–100, 0–10, 0–2.5 bar) y nivel combustible 0–10 V', () => {
    const pressCases: Array<[string, number, number]> = [
      ['sensor_press_400bar', 200, 12.0],
      ['sensor_press_100bar', 35, 9.6],
      ['sensor_press_10bar', 5, 12.0],
      ['sensor_press_2_5bar', 1.25, 12.0],
    ];

    for (const [defId, val, expectedMa] of pressCases) {
      const sPress: Sheet = {
        id: 'sp',
        name: defId,
        number: 1,
        components: [
          { id: 'v24', definitionId: 'vsrc_dc', refDes: 'V1', x: 4, y: 10, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { voltage: 24 } },
          { id: 'gnd', definitionId: 'gnd', refDes: 'GND', x: 4, y: 14, rotation: 0 as const, mirrorX: false, mirrorY: false, params: {} },
          { id: 'pt', definitionId: defId, refDes: 'B1', x: 10, y: 6, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { value: val } },
          { id: 'rsh', definitionId: 'res_generic', refDes: 'R1', x: 10, y: 12, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { resistance: 250 } },
        ],
        wires: [
          { id: 'w1', points: [{ x: 4, y: 8 }, { x: 4, y: 5 }, { x: 11, y: 5 }, { x: 11, y: 8 }] },
          { id: 'w2', points: [{ x: 9, y: 8 }, { x: 8, y: 8 }, { x: 8, y: 12 }] },
          { id: 'w3', points: [{ x: 12, y: 12 }, { x: 12, y: 14 }, { x: 4, y: 14 }, { x: 4, y: 12 }] },
        ],
        junctions: [],
        netLabels: [],
        texts: [],
        shapes: [],
      };
      const sim = new CircuitSimulator();
      expect(sim.loadCircuit(sPress, getDefinitionById)).toHaveLength(0);
      const fr = sim.runTo(0.01, 200e-6);
      expect(fr.errors).toHaveLength(0);
      expect(Number(fr.visualStates['pt']?.currentMa ?? 0)).toBeCloseTo(expectedMa, 1);
    }

    // Nivel combustible 0-10 V (0% -> 1 V, 100% -> 10 V + Pin 4 FULL a 0 V)
    const sFuel: Sheet = {
      id: 'sf',
      name: 'Fuel',
      number: 1,
      components: [
        { id: 'v24', definitionId: 'vsrc_dc', refDes: 'V1', x: 4, y: 10, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { voltage: 24 } },
        { id: 'gnd', definitionId: 'gnd', refDes: 'GND', x: 4, y: 16, rotation: 0 as const, mirrorX: false, mirrorY: false, params: {} },
        { id: 'fl', definitionId: 'sensor_fuel_0_10v', refDes: 'B2', x: 12, y: 8, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { value: 0 } },
        { id: 'rfull', definitionId: 'res_generic', refDes: 'R_F', x: 16, y: 8, rotation: 90 as const, mirrorX: false, mirrorY: false, params: { resistance: 1000 } },
      ],
      wires: [
        { id: 'w1', points: [{ x: 4, y: 8 }, { x: 4, y: 4 }, { x: 12, y: 4 }, { x: 12, y: 6 }] },
        { id: 'w2', points: [{ x: 12, y: 4 }, { x: 16, y: 4 }, { x: 16, y: 6 }] },
        { id: 'w3', points: [{ x: 14, y: 10 }, { x: 16, y: 10 }] },
        { id: 'w4', points: [{ x: 10, y: 10 }, { x: 10, y: 16 }, { x: 4, y: 16 }, { x: 4, y: 12 }] },
      ],
      junctions: [],
      netLabels: [],
      texts: [],
      shapes: [],
    };
    const simFuel = new CircuitSimulator();
    expect(simFuel.loadCircuit(sFuel, getDefinitionById)).toHaveLength(0);
    let frF = simFuel.runTo(0.01, 200e-6);
    expect(frF.pinVoltages['fl'][2]).toBeCloseTo(1.0, 1);
    expect(frF.pinVoltages['fl'][3]).toBeGreaterThan(20);

    simFuel.updateLiveState('fl', { value: 100 });
    frF = simFuel.runTo(0.02, 200e-6);
    expect(frF.pinVoltages['fl'][2]).toBeCloseTo(10.0, 1);
    expect(frF.pinVoltages['fl'][3]).toBeLessThan(0.5);
  });

  it('17. Sensores 3 hilos PNP/NPN (proximidad y nivel Bedia) y presostatos/termostatos con histéresis', () => {
    const sheetDig: Sheet = {
      id: 'sd',
      name: 'Dig3W',
      number: 1,
      components: [
        { id: 'v24', definitionId: 'vsrc_dc', refDes: 'V1', x: 4, y: 10, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { voltage: 24 } },
        { id: 'gnd', definitionId: 'gnd', refDes: 'GND', x: 4, y: 16, rotation: 0 as const, mirrorX: false, mirrorY: false, params: {} },
        { id: 'px', definitionId: 'sensor_prox_15mm', refDes: 'B1', x: 10, y: 8, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { active: true } },
        { id: 'rp', definitionId: 'res_generic', refDes: 'R_P', x: 10, y: 13, rotation: 90 as const, mirrorX: false, mirrorY: false, params: { resistance: 10000 } },
        { id: 'bd', definitionId: 'sensor_level_oil_npn', refDes: 'B2', x: 18, y: 8, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { active: true } },
        { id: 'rb', definitionId: 'res_generic', refDes: 'R_B', x: 18, y: 13, rotation: 90 as const, mirrorX: false, mirrorY: false, params: { resistance: 10000 } },
      ],
      wires: [
        { id: 'w1', points: [{ x: 4, y: 8 }, { x: 4, y: 4 }, { x: 18, y: 4 }] },
        { id: 'w2', points: [{ x: 9, y: 6 }, { x: 9, y: 4 }] },
        { id: 'w3', points: [{ x: 17, y: 6 }, { x: 17, y: 4 }] },
        { id: 'w4', points: [{ x: 11, y: 6 }, { x: 13, y: 6 }, { x: 13, y: 16 }, { x: 4, y: 16 }, { x: 4, y: 12 }] },
        { id: 'w5', points: [{ x: 19, y: 6 }, { x: 21, y: 6 }, { x: 21, y: 16 }, { x: 13, y: 16 }] },
        { id: 'w6', points: [{ x: 10, y: 10 }, { x: 10, y: 11 }] },
        { id: 'w7', points: [{ x: 10, y: 15 }, { x: 10, y: 16 }, { x: 13, y: 16 }] },
        { id: 'w8', points: [{ x: 18, y: 10 }, { x: 18, y: 11 }] },
        { id: 'w9', points: [{ x: 18, y: 15 }, { x: 23, y: 15 }, { x: 23, y: 4 }, { x: 18, y: 4 }] },
      ],
      junctions: [],
      netLabels: [],
      texts: [],
      shapes: [],
    };

    const simDig = new CircuitSimulator();
    expect(simDig.loadCircuit(sheetDig, getDefinitionById)).toHaveLength(0);
    let frDig = simDig.runTo(0.005, 100e-6);
    expect(frDig.pinVoltages['px'][2]).toBeGreaterThan(23);
    expect(frDig.pinVoltages['bd'][2]).toBeLessThan(0.5);

    simDig.updateLiveState('px', { active: false });
    simDig.updateLiveState('bd', { active: false });
    frDig = simDig.runTo(0.01, 100e-6);
    expect(frDig.pinVoltages['px'][2]).toBeLessThan(0.5);
    expect(frDig.pinVoltages['bd'][2]).toBeGreaterThan(23);

    // Termostato 92/87 °C con histéresis + Presostato 0.5 bar NC
    const sheetSw: Sheet = {
      id: 'ssw',
      name: 'Switches',
      number: 1,
      components: [
        { id: 'v24', definitionId: 'vsrc_dc', refDes: 'V1', x: 4, y: 10, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { voltage: 24 } },
        { id: 'gnd', definitionId: 'gnd', refDes: 'GND', x: 4, y: 16, rotation: 0 as const, mirrorX: false, mirrorY: false, params: {} },
        { id: 'ts', definitionId: 'tsw_92_87c', refDes: 'TH1', x: 10, y: 8, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { value: 80, closeAt: 92, openAt: 87 } },
        { id: 'rt', definitionId: 'res_generic', refDes: 'RT', x: 10, y: 13, rotation: 90 as const, mirrorX: false, mirrorY: false, params: { resistance: 1000 } },
        { id: 'ps', definitionId: 'psw_0_5bar_nc', refDes: 'PS1', x: 16, y: 8, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { value: 0, closeAt: 0.4, openAt: 0.5 } },
        { id: 'rp', definitionId: 'res_generic', refDes: 'RP', x: 16, y: 13, rotation: 90 as const, mirrorX: false, mirrorY: false, params: { resistance: 1000 } },
      ],
      wires: [
        { id: 'w1', points: [{ x: 4, y: 8 }, { x: 4, y: 5 }, { x: 16, y: 5 }, { x: 16, y: 6 }] },
        { id: 'w2', points: [{ x: 10, y: 5 }, { x: 10, y: 6 }] },
        { id: 'w3', points: [{ x: 10, y: 10 }, { x: 10, y: 11 }] },
        { id: 'w4', points: [{ x: 16, y: 10 }, { x: 16, y: 11 }] },
        { id: 'w5', points: [{ x: 10, y: 15 }, { x: 10, y: 16 }, { x: 4, y: 16 }, { x: 4, y: 12 }] },
        { id: 'w6', points: [{ x: 16, y: 15 }, { x: 16, y: 16 }, { x: 10, y: 16 }] },
      ],
      junctions: [],
      netLabels: [],
      texts: [],
      shapes: [],
    };
    const simSw = new CircuitSimulator();
    expect(simSw.loadCircuit(sheetSw, getDefinitionById)).toHaveLength(0);
    let frSw = simSw.runTo(0.005, 100e-6);
    expect(frSw.visualStates['ts']?.closed).toBe(false);
    expect(frSw.visualStates['ps']?.closed).toBe(true);

    simSw.updateLiveState('ts', { value: 93 });
    simSw.updateLiveState('ps', { value: 0.8 });
    frSw = simSw.runTo(0.01, 100e-6);
    expect(frSw.visualStates['ts']?.closed).toBe(true);
    expect(frSw.visualStates['ps']?.closed).toBe(false);

    simSw.updateLiveState('ts', { value: 89 });
    frSw = simSw.runTo(0.015, 100e-6);
    expect(frSw.visualStates['ts']?.closed).toBe(true);

    simSw.updateLiveState('ts', { value: 85 });
    frSw = simSw.runTo(0.02, 100e-6);
    expect(frSw.visualStates['ts']?.closed).toBe(false);
  });

  it('18. Relé DPDT 24 V, Doble Diodo de potencia y Conversor 24V/12V', () => {
    const sheetPwr: Sheet = {
      id: 'spwr',
      name: 'Power24V',
      number: 1,
      components: [
        { id: 'v24', definitionId: 'vsrc_dc', refDes: 'V1', x: 4, y: 12, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { voltage: 24 } },
        { id: 'gnd', definitionId: 'gnd', refDes: 'GND', x: 4, y: 18, rotation: 0 as const, mirrorX: false, mirrorY: false, params: {} },
        { id: 'dc', definitionId: 'dcdc_24v_12v', refDes: 'A_DC', x: 10, y: 8, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { vOut: 12, vMinIn: 18 } },
        { id: 'rl12', definitionId: 'res_generic', refDes: 'RL12', x: 16, y: 8, rotation: 90 as const, mirrorX: false, mirrorY: false, params: { resistance: 12 } },
        { id: 'kdp', definitionId: 'relay_dpdt_24v', refDes: 'K1', x: 12, y: 15, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { coilR: 600, vPullIn: 16 } },
        { id: 'rk1', definitionId: 'res_generic', refDes: 'RK1', x: 20, y: 13, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { resistance: 100 } },
        { id: 'dd', definitionId: 'diode_dual_mod', refDes: 'V_DD', x: 24, y: 8, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { vf: 0.64, rs: 0.04 } },
        { id: 'rd', definitionId: 'res_generic', refDes: 'RD', x: 28, y: 8, rotation: 90 as const, mirrorX: false, mirrorY: false, params: { resistance: 1000 } },
      ],
      wires: [
        { id: 'w1', points: [{ x: 4, y: 10 }, { x: 4, y: 4 }, { x: 22, y: 4 }, { x: 22, y: 7 }] },
        { id: 'w2', points: [{ x: 8, y: 7 }, { x: 8, y: 4 }] },
        { id: 'w3', points: [{ x: 8, y: 9 }, { x: 7, y: 9 }, { x: 7, y: 18 }, { x: 4, y: 18 }, { x: 4, y: 14 }] },
        { id: 'w4', points: [{ x: 12, y: 7 }, { x: 16, y: 7 }, { x: 16, y: 6 }] },
        { id: 'w5', points: [{ x: 12, y: 9 }, { x: 12, y: 10 }, { x: 16, y: 10 }] },
        { id: 'w6', points: [{ x: 9, y: 14 }, { x: 6, y: 14 }, { x: 6, y: 4 }] },
        { id: 'w7', points: [{ x: 9, y: 16 }, { x: 9, y: 18 }, { x: 7, y: 18 }] },
        { id: 'w8', points: [{ x: 13, y: 15 }, { x: 15, y: 15 }, { x: 15, y: 4 }] },
        { id: 'w9', points: [{ x: 13, y: 13 }, { x: 18, y: 13 }] },
        { id: 'w10', points: [{ x: 22, y: 13 }, { x: 22, y: 18 }, { x: 9, y: 18 }] },
        { id: 'w11', points: [{ x: 26, y: 7 }, { x: 28, y: 7 }, { x: 28, y: 6 }] },
        { id: 'w12', points: [{ x: 28, y: 10 }, { x: 28, y: 18 }, { x: 22, y: 18 }] },
      ],
      junctions: [],
      netLabels: [],
      texts: [],
      shapes: [],
    };
    const simPwr = new CircuitSimulator();
    expect(simPwr.loadCircuit(sheetPwr, getDefinitionById)).toHaveLength(0);
    const frPwr = simPwr.runTo(0.01, 100e-6);
    expect(frPwr.errors).toHaveLength(0);
    expect(Number(frPwr.visualStates['dc']?.vOut ?? 0)).toBeCloseTo(12.0, 1);
    expect(frPwr.visualStates['kdp']?.closed).toBe(true);
    expect(frPwr.pinVoltages['rk1'][0]).toBeGreaterThan(23);
    expect(frPwr.pinVoltages['dd'][1]).toBeGreaterThan(23.0);
    expect(frPwr.pinVoltages['dd'][1]).toBeLessThan(23.6);
  });

  it('19. Integridad del catálogo de 38 dispositivos, hojas de datos y ejemplo #30', () => {
    const newIds = [
      'sensor_temp_4_20ma',
      'sensor_press_400bar',
      'sensor_press_100bar',
      'sensor_press_10bar',
      'sensor_press_2_5bar',
      'sensor_fuel_0_10v',
      'sensor_prox_15mm',
      'sensor_prox_30mm',
      'sensor_prox_lube',
      'sensor_level_oil_npn',
      'sensor_level_water_npn',
      'sensor_level_swing_pnp',
      'sensor_level_grease_empty',
      'sensor_level_grease_full',
      'sw_filter_contam',
      'tsw_92_87c',
      'psw_20bar_no',
      'psw_0_5bar_nc',
      'psw_air_508mm',
      'rocker_1p_mom',
      'rocker_2w_mom',
      'rocker_1p_onoff',
      'rocker_2p_onoff',
      'rocker_wiper_dpdt',
      'sw_seat_24v',
      'valve_prop_servo_23r',
      'valve_prop_pump_650',
      'valve_prop_reg_820',
      'valve_onoff_19r',
      'valve_onoff_26r',
      'relay_spdt_iec_24v',
      'relay_dpdt_24v',
      'relay_bat_main_24v',
      'relay_pwr_150a',
      'relay_pwr_50a',
      'diode_term_din',
      'diode_dual_mod',
      'dcdc_24v_12v',
    ];

    for (const id of newIds) {
      const def = getDefinitionById(id);
      expect(def, `Falta definición ${id}`).toBeDefined();
      expect(INDUSTRIAL_DATASHEETS[id], `Falta hoja de datos ${id}`).toBeDefined();
      const ds = getDatasheetForDefinition(def!);
      expect(ds.pins.length).toBeGreaterThanOrEqual(2);
      expect(ds.diagnostics.length).toBeGreaterThanOrEqual(1);
    }

    const ex30 = EXAMPLE_CIRCUITS.find((e) => e.id === 'industrial_diagnostic_bench');
    expect(ex30).toBeDefined();
    const proj30 = ex30!.build();
    const sim30 = new CircuitSimulator();
    expect(sim30.loadCircuit(proj30.sheets[0], getDefinitionById)).toHaveLength(0);
    const fr30 = sim30.runTo(0.02, 100e-6);
    expect(fr30.errors).toHaveLength(0);
  });

  it('20. Interruptor basculante 2 polos + doble LED (ROCKER-2P) y Relé 150 A (RELAY-PWR-150A)', () => {
    const sheetRock: Sheet = {
      id: 'srk',
      name: 'RockerAndPowerRelay',
      number: 1,
      components: [
        { id: 'v24', definitionId: 'vsrc_dc', refDes: 'V1', x: 4, y: 12, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { voltage: 24 } },
        { id: 'gnd', definitionId: 'gnd', refDes: 'GND', x: 4, y: 20, rotation: 0 as const, mirrorX: false, mirrorY: false, params: {} },
        // rocker_2p_onoff en (12, 10):
        // Pines: 2(9,7), 3(9,13), 5(11,7), 6(11,13), 7(+L1)(13,7), 8(-L1)(13,13), 10(+L2)(15,7), 9(-L2)(15,13)
        { id: 'rk', definitionId: 'rocker_2p_onoff', refDes: 'S1', x: 12, y: 10, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { pos: '1' } },
        // Relé 150A en (22, 10): A1(20,9), A2(20,11), 1(24,9), 2(24,11)
        { id: 'k150', definitionId: 'relay_pwr_150a', refDes: 'K1', x: 22, y: 10, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { coilR: 60, vPullIn: 15 } },
        { id: 'rload1', definitionId: 'res_generic', refDes: 'R1', x: 11, y: 17, rotation: 90 as const, mirrorX: false, mirrorY: false, params: { resistance: 100 } },
        { id: 'rload2', definitionId: 'res_generic', refDes: 'R2', x: 24, y: 16, rotation: 90 as const, mirrorX: false, mirrorY: false, params: { resistance: 10 } },
      ],
      wires: [
        // Bus +24 V y = 4
        { id: 'w1', points: [{ x: 4, y: 10 }, { x: 4, y: 4 }, { x: 24, y: 4 }, { x: 24, y: 9 }] },
        // Bus GND y = 20
        { id: 'w2', points: [{ x: 4, y: 14 }, { x: 4, y: 20 }, { x: 24, y: 20 }, { x: 24, y: 18 }] },
        // Alimentar pin 2 (9,7), pin 5 (11,7) y LED 7(+L1) (13,7) desde bus +24 V
        { id: 'w3', points: [{ x: 9, y: 7 }, { x: 9, y: 4 }] },
        { id: 'w4', points: [{ x: 11, y: 7 }, { x: 11, y: 4 }] },
        { id: 'w5', points: [{ x: 13, y: 7 }, { x: 13, y: 4 }] },
        // Pin 8(-L1) (13,13) a GND; Pin 6 (11,13) a R1(11,15)->(11,19)->GND
        { id: 'w6', points: [{ x: 13, y: 13 }, { x: 13, y: 20 }] },
        { id: 'w7', points: [{ x: 11, y: 13 }, { x: 11, y: 15 }] },
        { id: 'w8', points: [{ x: 11, y: 19 }, { x: 11, y: 20 }] },
        // Pin 3 (9,13) -> K1 A1(20,9) por y = 14
        { id: 'w9', points: [{ x: 9, y: 13 }, { x: 9, y: 14 }, { x: 18, y: 14 }, { x: 18, y: 9 }, { x: 20, y: 9 }] },
        // K1 A2(20,11) a GND
        { id: 'w10', points: [{ x: 20, y: 11 }, { x: 20, y: 20 }] },
        // K1 contacto 2 (24,11) -> R2(24,14)->(24,18)->GND
        { id: 'w11', points: [{ x: 24, y: 11 }, { x: 24, y: 14 }] },
      ],
      junctions: [],
      netLabels: [],
      texts: [],
      shapes: [],
    };

    const sim = new CircuitSimulator();
    expect(sim.loadCircuit(sheetRock, getDefinitionById)).toHaveLength(0);
    let fr = sim.runTo(0.01, 100e-6);
    expect(fr.errors).toHaveLength(0);
    expect(fr.visualStates['rk']?.led1On).toBe(true);
    expect(fr.pinVoltages['rload1'][0]).toBeGreaterThan(23);
    expect(fr.visualStates['k150']?.closed).toBe(true);
    expect(fr.pinVoltages['rload2'][0]).toBeGreaterThan(23);

    sim.updateLiveState('rk', { pos: 0 });
    fr = sim.runTo(0.02, 100e-6);
    expect(fr.pinVoltages['rload1'][0]).toBeLessThan(0.2);
    expect(fr.visualStates['k150']?.closed).toBe(false);
    expect(fr.pinVoltages['rload2'][0]).toBeLessThan(0.2);
  });

  it('21. Cruces de cables en + sin nodo automático (incluyendo tramos colineales) vs unión real en T', () => {
    // 1) Cable horizontal dibujado en 2 tramos que se encuentran en (10, 6) + cable vertical cruzándolo por (10, 6):
    // NO debe crear nodo ni conectar eléctricamente las dos líneas.
    const crossSheet: Sheet = {
      id: 'sc',
      name: 'Cross',
      number: 1,
      components: [
        { id: 'v1', definitionId: 'vsrc_dc', refDes: 'V1', x: 4, y: 6, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { voltage: 24 } },
        { id: 'v2', definitionId: 'vsrc_dc', refDes: 'V2', x: 10, y: 2, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { voltage: 5 } },
        { id: 'gnd', definitionId: 'gnd', refDes: 'GND', x: 4, y: 12, rotation: 0 as const, mirrorX: false, mirrorY: false, params: {} },
      ],
      wires: [
        // Tramo horizontal 1: (6,6)->(10,6) y Tramo horizontal 2: (10,6)->(16,6)
        { id: 'wh1', points: [{ x: 6, y: 6 }, { x: 10, y: 6 }] },
        { id: 'wh2', points: [{ x: 10, y: 6 }, { x: 16, y: 6 }] },
        // Cable vertical que cruza por (10, 6): (10,4)->(10,10)
        { id: 'wv', points: [{ x: 10, y: 4 }, { x: 10, y: 10 }] },
      ],
      junctions: [],
      netLabels: [],
      texts: [],
      shapes: [],
    };
    const nl = extractNetlist(crossSheet, getDefinitionById);
    expect(nl.wireNodes['wh1']).toBe(nl.wireNodes['wh2']);
    expect(nl.wireNodes['wh1']).not.toBe(nl.wireNodes['wv']);
    expect(nl.computedJunctions.some((j) => j.x === 10 && j.y === 6)).toBe(false);

    // 2) Unión real en T: w_branch termina en (12, 6) sobre wh2 -> SÍ debe conectarse y dibujar nodo
    const tSheet: Sheet = {
      ...crossSheet,
      wires: [
        ...crossSheet.wires,
        { id: 'wt', points: [{ x: 12, y: 6 }, { x: 12, y: 10 }] },
      ],
    };
    const nlT = extractNetlist(tSheet, getDefinitionById);
    expect(nlT.wireNodes['wt']).toBe(nlT.wireNodes['wh2']);
    expect(nlT.computedJunctions.some((j) => j.x === 12 && j.y === 6)).toBe(true);

    // 3) mergeCollinearWire fusiona tramos continuos pero respeta puntos protegidos (ej. pines)
    const mergedFree = mergeCollinearWire(
      [{ id: 'w1', points: [{ x: 2, y: 6 }, { x: 10, y: 6 }] }],
      [{ x: 10, y: 6 }, { x: 16, y: 6 }],
      false,
      'w2',
      new Set()
    );
    expect(mergedFree).toHaveLength(1);
    expect(mergedFree[0].points).toEqual([{ x: 2, y: 6 }, { x: 16, y: 6 }]);

    const notMergedPin = mergeCollinearWire(
      [{ id: 'w1', points: [{ x: 2, y: 6 }, { x: 10, y: 6 }] }],
      [{ x: 10, y: 6 }, { x: 16, y: 6 }],
      false,
      'w2',
      new Set(['100,60'])
    );
    expect(notMergedPin).toHaveLength(2);

    // 4) Una unión explícita en el cruce en + SÍ conecta ambos cables y dibuja el nodo
    const explicitCrossSheet: Sheet = {
      ...crossSheet,
      junctions: [{ x: 10, y: 6 }],
    };
    const nlExplicit = extractNetlist(explicitCrossSheet, getDefinitionById);
    expect(nlExplicit.wireNodes['wh1']).toBe(nlExplicit.wireNodes['wv']);
    expect(nlExplicit.computedJunctions.some((j) => j.x === 10 && j.y === 6)).toBe(true);
  });

  it('22. Coherencia entre vista previa de símbolos y características del dispositivo (sin params explícitos)', () => {
    const captureTexts = (defId: string): string[] => {
      const def = getDefinitionById(defId);
      expect(def, `Falta definición ${defId}`).toBeDefined();
      const texts: string[] = [];
      const noop = () => {};
      const mockCtx = {
        save: noop,
        restore: noop,
        beginPath: noop,
        closePath: noop,
        moveTo: noop,
        lineTo: noop,
        arc: noop,
        quadraticCurveTo: noop,
        bezierCurveTo: noop,
        stroke: noop,
        fill: noop,
        strokeRect: noop,
        fillRect: noop,
        setLineDash: noop,
        fillText: (text: string) => {
          texts.push(String(text));
        },
        strokeStyle: '',
        fillStyle: '',
        lineWidth: 1,
        lineCap: 'round',
        lineJoin: 'round',
        font: '',
        textAlign: 'left',
        textBaseline: 'middle',
      } as unknown as CanvasRenderingContext2D;

      drawComponentSymbol(mockCtx, def!, {
        standard: 'IEC',
        strokeColor: '#ffffff',
        unitPx: 20,
      });
      return texts;
    };

    const p400 = captureTexts('sensor_press_400bar');
    expect(p400).toContain('0..400bar / 4-20mA');
    expect(p400).toContain('200 bar');
    expect(p400.some((t) => t.includes('-50..150'))).toBe(false);

    const p25 = captureTexts('sensor_press_2_5bar');
    expect(p25).toContain('0..2.5bar / 4-20mA');
    expect(p25).toContain('1.2 bar');

    const tTemp = captureTexts('sensor_temp_4_20ma');
    expect(tTemp).toContain('-50..150°C / 4-20mA');
    expect(tTemp).toContain('20 °C');

    const tsw = captureTexts('tsw_92_87c');
    expect(tsw).toContain('≥92°C');
    expect(tsw).toContain('NA');

    const pswNc = captureTexts('psw_0_5bar_nc');
    expect(pswNc).toContain('<0.5bar');
    expect(pswNc).toContain('NC');

    const oilNpn = captureTexts('sensor_level_oil_npn');
    expect(oilNpn).toContain('ACEITE / PTO');
    expect(oilNpn).toContain('NPN');

    const ctrlHyd = captureTexts('ctrl_mobile_hyd');
    expect(ctrlHyd).toContain('VREF 10V');
  });

  it('23. Semiconductores reales de hoja de datos: IGBT con/sin diodo antiparalelo, MOSFET body diode y módulos medio puente', () => {
    const buildReverseSheet = (defId: string): Sheet => ({
      id: `rev_${defId}`,
      name: defId,
      number: 1,
      components: [
        { id: 'v1', definitionId: 'vsrc_dc', refDes: 'V1', x: 2, y: 8, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { voltage: 10 } },
        { id: 'gnd', definitionId: 'gnd', refDes: 'GND', x: 2, y: 12, rotation: 0 as const, mirrorX: false, mirrorY: false, params: {} },
        { id: 'rload', definitionId: 'res_generic', refDes: 'R1', x: 6, y: 6, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { resistance: 10 } },
        { id: 'q1', definitionId: defId, refDes: 'Q1', x: 12, y: 10, rotation: 0 as const, mirrorX: false, mirrorY: false, params: {} },
      ],
      wires: [
        { id: 'w1', points: [{ x: 2, y: 10 }, { x: 2, y: 12 }] },
        { id: 'w2', points: [{ x: 2, y: 6 }, { x: 4, y: 6 }] },
        { id: 'w3', points: [{ x: 8, y: 6 }, { x: 8, y: 12 }, { x: 13, y: 12 }] },
        { id: 'w4', points: [{ x: 10, y: 10 }, { x: 10, y: 12 }] },
        { id: 'w5', points: [{ x: 13, y: 8 }, { x: 15, y: 8 }, { x: 15, y: 14 }, { x: 2, y: 14 }, { x: 2, y: 12 }] },
      ],
      junctions: [],
      netLabels: [],
      texts: [],
      shapes: [],
    });

    // 1) IKW40N120H3 (con diodo antiparalelo integrado) debe conducir en inversa con Vge = 0 V
    const simIkw = new CircuitSimulator();
    expect(simIkw.loadCircuit(buildReverseSheet('igbt_ikw40n120'), getDefinitionById)).toHaveLength(0);
    const frIkw = simIkw.runTo(0.002, 100e-6);
    expect(frIkw.errors).toHaveLength(0);
    expect(frIkw.componentCurrents['rload']).toBeGreaterThan(0.7);
    expect(frIkw.pinVoltages['q1'][2]).toBeLessThan(2.5);

    // 2) IRG4PC50U (sin diodo antiparalelo) debe bloquear en inversa con Vge = 0 V
    const simNoD = new CircuitSimulator();
    expect(simNoD.loadCircuit(buildReverseSheet('igbt_irg4pc50'), getDefinitionById)).toHaveLength(0);
    const frNoD = simNoD.runTo(0.002, 100e-6);
    expect(frNoD.errors).toHaveLength(0);
    expect(Math.abs(frNoD.componentCurrents['rload'])).toBeLessThan(1e-3);

    // 3) IRG4PC50UD (variante CoPack con diodo HEXFRED) sí debe conducir en inversa
    const simHex = new CircuitSimulator();
    expect(simHex.loadCircuit(buildReverseSheet('igbt_irg4pc50ud'), getDefinitionById)).toHaveLength(0);
    const frHex = simHex.runTo(0.002, 100e-6);
    expect(frHex.componentCurrents['rload']).toBeGreaterThan(0.75);

    // 4) IRF3205 (Rds(on) 8 mΩ real y diodo parásito de cuerpo S->D)
    const irf3205 = getDefinitionById('nmos_irf3205')!;
    expect(irf3205.params.find((p) => p.key === 'ron')?.defaultValue).toBe(0.008);
    expect(irf3205.packageName).toBe('TO-220AB');
    const simMos = new CircuitSimulator();
    expect(simMos.loadCircuit(buildReverseSheet('nmos_irf3205'), getDefinitionById)).toHaveLength(0);
    const frMos = simMos.runTo(0.002, 100e-6);
    expect(frMos.componentCurrents['rload']).toBeGreaterThan(0.75);

    // 5) Módulos medio puente reales SKM100GB12T4 y CM100DY-24A con 5 terminales funcionales
    const skm = getDefinitionById('igbt_skm100gb')!;
    const cm = getDefinitionById('igbt_cm100dy')!;
    expect(skm.modelType).toBe('igbt_half_bridge');
    expect(skm.pins).toHaveLength(5);
    expect(cm.modelType).toBe('igbt_half_bridge');
    expect(cm.pins).toHaveLength(5);

    // 6) Hojas de datos reales disponibles en el visor integrado
    const dsIkw = getDatasheetForDefinition(getDefinitionById('igbt_ikw40n120')!);
    expect(dsIkw.title).toContain('IKW40N120H3');
    expect(dsIkw.specs.some((s) => s.value.includes('1200 V'))).toBe(true);
    const dsSkm = getDatasheetForDefinition(skm);
    expect(dsSkm.title).toContain('SKM100GB12T4');
  });
});
