/**
 * Pruebas unitarias e integración eléctrica del ecosistema PLC Modular de CircuitMay:
 * - Escalado analógico Siemens 0..27648 y detección de rotura de hilo (< 3,6 mA)
 * - Compilador/intérprete SCL (IEC 61131-3: IF/ELSIF, TON, CTU, R_TRIG, FC105, SCALE_X)
 * - Transpilador AWL/STL (STEP 7 S7-300/400) -> SCL e importador CSV de tags
 * - Motor Ladder KOP/LAD y conversión ladderToScl
 * - Simulación eléctrica física completa en CircuitSimulator (PLC-400 + PT-400BAR + Q0.0)
 * - Carga sin errores de los ejemplos #31–#33 y coherencia de vista previa de símbolos PLC
 */

import { describe, expect, it } from 'vitest';
import type { Sheet } from '../core/types';
import { CircuitSimulator } from '../engine/simulator';
import { EXAMPLE_CIRCUITS } from '../examples/examples';
import { getDatasheetForDefinition } from '../library/datasheets';
import { getDefinitionById } from '../library/registry';
import {
  fc105Scale,
  fc106Unscale,
  maToSiemensCounts,
  siemensCountsToMa,
  siemensCountsToVolts,
  voltsToSiemensCounts,
} from '../plc/analog';
import { importTagTableCsv, transpileAwlToScl } from '../plc/importers';
import { cloneDefaultLadderNetworks, executeLadder, ladderToScl } from '../plc/ladder';
import { createPlcMemory } from '../plc/memory';
import { compileScl, executeScl } from '../plc/sclParser';
import { drawComponentSymbol } from '../symbols/drawSymbol';

describe('Ecosistema PLC Modular — CircuitMay', () => {
  it('1. Escalado analógico Siemens 0..27648 y rotura de lazo 4–20 mA', () => {
    expect(maToSiemensCounts(4.0)).toEqual({ counts: 0, wireBreak: false, overflow: false });
    expect(maToSiemensCounts(12.0)).toEqual({ counts: 13824, wireBreak: false, overflow: false });
    expect(maToSiemensCounts(20.0)).toEqual({ counts: 27648, wireBreak: false, overflow: false });

    const broken = maToSiemensCounts(2.1);
    expect(broken.wireBreak).toBe(true);
    expect(broken.counts).toBe(-32768);

    expect(voltsToSiemensCounts(5.0).counts).toBe(13824);
    expect(voltsToSiemensCounts(10.0).counts).toBe(27648);

    expect(siemensCountsToVolts(13824)).toBeCloseTo(5.0, 2);
    expect(siemensCountsToMa(13824)).toBeCloseTo(12.0, 2);

    expect(fc105Scale(13824, 0, 400)).toBeCloseTo(200, 1);
    expect(fc106Unscale(200, 0, 400)).toBe(13824);
  });

  it('2. Compilador e intérprete SCL (IF/ELSIF, TON, CTU, R_TRIG, FC105 y símbolos)', () => {
    const src = `
      "Bomba" := ("Marcha" OR "Bomba") AND NOT "Paro";
      T1(IN := "Bomba", PT := T#500ms);
      Q0.1 := T1.Q;
      MD0 := FC105(IN := IW256, LO_LIM := 0.0, HI_LIM := 400.0);
      IF MD0 >= 250.0 THEN
        M0.5 := TRUE;
      ELSE
        M0.5 := FALSE;
      END_IF;
    `;
    const compiled = compileScl(src);
    expect(compiled.errors).toHaveLength(0);

    const mem = createPlcMemory();
    const symMap = { MARCHA: 'I0.0', PARO: 'I0.1', BOMBA: 'Q0.0' };

    // Pulsar marcha + 200 bar (13824 cuentas)
    mem.I['I0.0'] = true;
    mem.IW['IW256'] = 13824;
    executeScl(compiled.ast, mem, 100, symMap);
    expect(mem.Q['Q0.0']).toBe(true);
    expect(mem.Q['Q0.1']).toBe(false);
    expect(mem.MD['MD0']).toBeCloseTo(200, 1);
    expect(mem.M['M0.5']).toBe(false);

    // Soltar marcha (se mantiene enclavado) y completar 500 ms + subir a 300 bar
    mem.I['I0.0'] = false;
    mem.IW['IW256'] = 20736;
    for (let i = 0; i < 4; i++) executeScl(compiled.ast, mem, 100, symMap);
    expect(mem.Q['Q0.0']).toBe(true);
    expect(mem.Q['Q0.1']).toBe(true);
    expect(mem.M['M0.5']).toBe(true);

    // Error de sintaxis reportado limpiamente
    const bad = compileScl('IF I0.0 THEN Q0.0 := TRUE;');
    expect(bad.errors.length).toBeGreaterThan(0);
  });

  it('3. Transpilador AWL/STL (STEP 7 S7-300/400) a SCL e importador CSV de tags', () => {
    const awl = `
      NETWORK 1
        A I0.0
        AN I0.1
        = Q0.0
      NETWORK 2
        A Q0.0
        L S5T#2s
        SD T1
        A T1
        = Q0.1
    `;
    const res = transpileAwlToScl(awl);
    const compiled = compileScl(res.scl);
    expect(compiled.errors).toHaveLength(0);

    const mem = createPlcMemory();
    mem.I['I0.0'] = true;
    mem.I['I0.1'] = false;
    executeScl(compiled.ast, mem, 1000);
    expect(mem.Q['Q0.0']).toBe(true);
    expect(mem.Q['Q0.1']).toBe(false);
    executeScl(compiled.ast, mem, 1000);
    expect(mem.Q['Q0.1']).toBe(true);

    const csv = 'Name;Logical Address;Data Type\nMarcha;%I0.0;BOOL\nPresion;%IW256;INT\n';
    const tags = importTagTableCsv(csv);
    expect(tags).toEqual([
      { symbol: 'Marcha', address: 'I0.0', dataType: 'BOOL' },
      { symbol: 'Presion', address: 'IW256', dataType: 'INT' },
    ]);
  });

  it('4. Motor Ladder (KOP/LAD): enclavamiento, TON y exportación ladderToScl', () => {
    const nets = cloneDefaultLadderNetworks();
    const mem = createPlcMemory();

    mem.I['I0.0'] = true;
    const live1 = executeLadder(nets, mem, 500);
    expect(mem.Q['Q0.0']).toBe(true);
    expect(live1.energizedCoils['net_1']).toBe(true);
    expect(mem.Q['Q0.1']).toBe(false);

    // Completar 2 s en TON T1 manteniendo enclavamiento
    mem.I['I0.0'] = false;
    for (let i = 0; i < 3; i++) executeLadder(nets, mem, 500);
    expect(mem.Q['Q0.0']).toBe(true);
    expect(mem.Q['Q0.1']).toBe(true);

    // El SCL generado desde Ladder compila sin errores
    const scl = ladderToScl(nets);
    expect(compileScl(scl).errors).toHaveLength(0);
  });

  it('5. Simulación física MNA completa con PLC-400 + PT-400BAR (4-20 mA) + carga en Q0.0', () => {
    const sheet: Sheet = {
      id: 'splc',
      name: 'PLC400Phys',
      number: 1,
      components: [
        { id: 'v24', definitionId: 'vsrc_dc', refDes: 'V1', x: 4, y: 14, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { voltage: 24 } },
        { id: 'gnd', definitionId: 'gnd', refDes: 'GND', x: 4, y: 24, rotation: 0 as const, mirrorX: false, mirrorY: false, params: {} },
        { id: 'pt', definitionId: 'sensor_press_400bar', refDes: 'B1', x: 8, y: 10, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { value: 200 } },
        {
          id: 'plc',
          definitionId: 'plc_s7_400',
          refDes: 'PLC1',
          x: 18,
          y: 12,
          rotation: 0 as const,
          mirrorX: false,
          mirrorY: false,
          params: {
            execMode: 'web_scl',
            cpuRun: true,
            scanTimeMs: 5,
            plcScl: 'Q0.0 := IW256 >= 10000; QW256 := IW256;',
          },
        },
        { id: 'rload', definitionId: 'res_generic', refDes: 'R1', x: 28, y: 10, rotation: 90 as const, mirrorX: false, mirrorY: false, params: { resistance: 48 } },
      ],
      wires: [
        { id: 'w1', points: [{ x: 4, y: 12 }, { x: 4, y: 2 }, { x: 18, y: 2 }, { x: 18, y: 3 }] },
        { id: 'w2', points: [{ x: 4, y: 16 }, { x: 4, y: 24 }, { x: 18, y: 24 }, { x: 18, y: 21 }] },
        { id: 'w3', points: [{ x: 9, y: 12 }, { x: 9, y: 2 }] },
        { id: 'w4', points: [{ x: 7, y: 12 }, { x: 7, y: 15 }, { x: 12, y: 15 }] },
        { id: 'w5', points: [{ x: 24, y: 8 }, { x: 28, y: 8 }] },
        { id: 'w6', points: [{ x: 28, y: 12 }, { x: 28, y: 24 }, { x: 18, y: 24 }] },
      ],
      junctions: [],
      netLabels: [],
      texts: [],
      shapes: [],
    };

    const sim = new CircuitSimulator();
    expect(sim.loadCircuit(sheet, getDefinitionById)).toHaveLength(0);
    let fr = sim.runTo(0.02, 500e-6);
    expect(fr.errors).toHaveLength(0);

    const vs = fr.visualStates['plc'];
    expect(vs?.powered).toBe(true);
    expect(vs?.cpuRun).toBe(true);
    const snap = JSON.parse(String(vs?.ioSnapshotJson ?? '{}'));
    expect(snap['IW256']).toBeGreaterThan(13500);
    expect(snap['IW256']).toBeLessThan(14100);
    expect(snap['Q0.0']).toBe(true);
    expect(fr.pinVoltages['rload'][0]).toBeGreaterThan(22);

    // Pasar CPU a STOP -> salida Q0.0 debe caer a ~0 V
    sim.updateLiveState('plc', { cpuRun: false });
    fr = sim.runTo(0.03, 500e-6);
    expect(fr.visualStates['plc']?.cpuRun).toBe(false);
    expect(fr.pinVoltages['rload'][0]).toBeLessThan(0.5);
  });

  it('6. Catálogo de 5 PLCs modulares, hojas de datos, ejemplos #31-#33 y vista previa de símbolo', () => {
    const plcIds = ['plc_s7_400', 'plc_s7_300', 'plc_s7_1200', 'plc_s7_1500', 'plc_et200_io'];
    for (const id of plcIds) {
      const def = getDefinitionById(id);
      expect(def).toBeDefined();
      const ds = getDatasheetForDefinition(def!);
      expect(ds.specs.length).toBeGreaterThanOrEqual(4);
    }

    for (const exId of ['plc_s7_400_motor_ladder', 'plc_s7_1500_hyd_scl', 'plc_s7_400_online_bridge']) {
      const ex = EXAMPLE_CIRCUITS.find((e) => e.id === exId);
      expect(ex, `Falta ejemplo ${exId}`).toBeDefined();
      const proj = ex!.build();
      const sim = new CircuitSimulator();
      expect(sim.loadCircuit(proj.sheets[0], getDefinitionById)).toHaveLength(0);
      const fr = sim.runTo(0.02, ex!.dt);
      expect(fr.errors).toHaveLength(0);
    }

    // Coherencia de vista previa de símbolo para PLC-400 sin params explícitos
    const def400 = getDefinitionById('plc_s7_400')!;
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
    drawComponentSymbol(mockCtx, def400, { standard: 'IEC', strokeColor: '#fff', unitPx: 12 });
    expect(texts).toContain('PLC-400');
    expect(texts).toContain('IW256');
    expect(texts).toContain('Q0.0');
  });

  it('7. Detección física de rotura de hilo (< 3,6 mA -> SF = true, IW256 = -32768) y salida analógica física AO 0–10 V (QW256)', () => {
    const sheet: Sheet = {
      id: 'splc-ao',
      name: 'PLCRoturaAO',
      number: 1,
      components: [
        { id: 'v24', definitionId: 'vsrc_dc', refDes: 'V1', x: 4, y: 14, rotation: 0 as const, mirrorX: false, mirrorY: false, params: { voltage: 24 } },
        { id: 'gnd', definitionId: 'gnd', refDes: 'GND', x: 4, y: 24, rotation: 0 as const, mirrorX: false, mirrorY: false, params: {} },
        {
          id: 'plc',
          definitionId: 'plc_s7_400',
          refDes: 'PLC1',
          x: 18,
          y: 12,
          rotation: 0 as const,
          mirrorX: false,
          mirrorY: false,
          params: {
            execMode: 'web_scl',
            cpuRun: true,
            scanTimeMs: 5,
            plcScl: 'QW256 := 13824;',
          },
        },
        { id: 'rao', definitionId: 'res_generic', refDes: 'R_AO', x: 28, y: 18, rotation: 90 as const, mirrorX: false, mirrorY: false, params: { resistance: 10000 } },
      ],
      wires: [
        { id: 'w1', points: [{ x: 4, y: 12 }, { x: 4, y: 2 }, { x: 18, y: 2 }, { x: 18, y: 3 }] },
        { id: 'w2', points: [{ x: 4, y: 16 }, { x: 4, y: 24 }, { x: 18, y: 24 }, { x: 18, y: 21 }] },
        // QW256 está en (24, 16) -> R_AO pin superior en (28, 16), pin inferior en (28, 20) -> GND
        { id: 'w3', points: [{ x: 24, y: 16 }, { x: 28, y: 16 }] },
        { id: 'w4', points: [{ x: 28, y: 20 }, { x: 28, y: 24 }, { x: 18, y: 24 }] },
      ],
      junctions: [],
      netLabels: [],
      texts: [],
      shapes: [],
    };

    const sim = new CircuitSimulator();
    expect(sim.loadCircuit(sheet, getDefinitionById)).toHaveLength(0);
    const fr = sim.runTo(0.02, 500e-6);
    expect(fr.errors).toHaveLength(0);

    const vs = fr.visualStates['plc'];
    expect(vs?.sf).toBe(true);
    expect(vs?.wireBreak).toBe(true);
    const ioSnap = JSON.parse(String(vs?.ioSnapshotJson ?? '{}'));
    expect(ioSnap['IW256']).toBe(-32768);
    expect(fr.pinVoltages['rao'][0]).toBeCloseTo(5.0, 1);
  });
});
