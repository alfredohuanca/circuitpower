/**
 * Pruebas de aceptación automáticas de la Etapa 1 (sección 4.9).
 * Verifica el motor MNA/NR, los modelos de potencia/digitales, la biblioteca (>=250),
 * los ejemplos (>=25) y la persistencia JSON round-trip.
 */

import { describe, expect, it } from 'vitest';
import { runERC } from '../core/erc';
import { deserializeProject, serializeProject } from '../core/serialization';
import { CircuitSimulator } from '../engine/simulator';
import { EXAMPLE_CIRCUITS } from '../examples/examples';
import { getAllDefinitions, getDefinitionById } from '../library/registry';

function getExample(id: string) {
  const ex = EXAMPLE_CIRCUITS.find((e) => e.id === id);
  if (!ex) throw new Error(`Ejemplo no encontrado: ${id}`);
  return ex;
}

describe('Pruebas de aceptación — SimuPlant Etapa 1', () => {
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

  it('9. Guardar y abrir proyecto (.simuplant.json) round-trip idéntico', () => {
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
});
