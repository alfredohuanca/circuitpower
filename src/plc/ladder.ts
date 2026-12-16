/**
 * Motor y serializador del editor gráfico Ladder (KOP/LAD) IEC 61131-3.
 * Permite simular segmentos directamente en el Web Worker y convertirlos a SCL.
 */

import { fc105Scale } from './analog';
import {
  detectEdge,
  readPlcBool,
  readPlcNum,
  stepCounterBlock,
  stepTimerBlock,
  writePlcValue,
} from './memory';
import type { LadderBlock, LadderContact, LadderNetwork, PlcLadderLiveState, PlcMemory } from './types';

export const DEFAULT_LADDER_NETWORKS: LadderNetwork[] = [
  {
    id: 'net_1',
    title: 'Segmento 1: Arranque / Paro con enclavamiento (Motor Q0.0)',
    branches: [
      [
        { id: 'c1', kind: 'NO', address: 'I0.0' },
        { id: 'c2', kind: 'NC', address: 'I0.1' },
      ],
      [
        { id: 'c3', kind: 'NO', address: 'Q0.0' },
        { id: 'c4', kind: 'NC', address: 'I0.1' },
      ],
    ],
    block: { kind: 'NONE' },
    coil: { kind: 'COIL', address: 'Q0.0' },
  },
  {
    id: 'net_2',
    title: 'Segmento 2: Temporizador TON (2 s) hacia salida Q0.1',
    branches: [[{ id: 'c5', kind: 'NO', address: 'Q0.0' }]],
    block: { kind: 'TON', name: 'T1', ptMs: 2000 },
    coil: { kind: 'COIL', address: 'Q0.1' },
  },
];

export function cloneDefaultLadderNetworks(): LadderNetwork[] {
  return JSON.parse(JSON.stringify(DEFAULT_LADDER_NETWORKS)) as LadderNetwork[];
}

export function parseLadderNetworks(raw?: string): LadderNetwork[] {
  if (!raw || !raw.trim()) return cloneDefaultLadderNetworks();
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return cloneDefaultLadderNetworks();
    return parsed as LadderNetwork[];
  } catch {
    return cloneDefaultLadderNetworks();
  }
}

export function serializeLadderNetworks(nets: LadderNetwork[]): string {
  return JSON.stringify(nets);
}

function evalContact(
  c: LadderContact,
  mem: PlcMemory,
  symbolMap?: Record<string, string>
): boolean {
  const val = readPlcBool(mem, c.address, symbolMap);
  if (c.kind === 'NO') return val;
  if (c.kind === 'NC') return !val;
  if (c.kind === 'P') return detectEdge(mem, `LAD_P_${c.id}_${c.address}`, val, true);
  return detectEdge(mem, `LAD_N_${c.id}_${c.address}`, val, false);
}

function evalBlock(
  powerIn: boolean,
  block: LadderBlock | undefined,
  mem: PlcMemory,
  dtMs: number,
  symbolMap?: Record<string, string>
): boolean {
  if (!block || block.kind === 'NONE') return powerIn;
  switch (block.kind) {
    case 'TON':
    case 'TOF': {
      const res = stepTimerBlock(
        mem,
        block.name || 'T1',
        block.kind,
        powerIn,
        block.ptMs ?? 1000,
        dtMs
      );
      return res.q;
    }
    case 'CTU': {
      const res = stepCounterBlock(mem, block.name || 'C1', 'CTU', powerIn, false, block.pv ?? 5);
      return res.q;
    }
    case 'CMP_GT':
    case 'CMP_LT':
    case 'CMP_GE':
    case 'CMP_LE':
    case 'CMP_EQ': {
      if (!powerIn) return false;
      const l = readPlcNum(mem, block.leftAddr || 'IW256', symbolMap);
      const r = block.rightVal ?? 0;
      if (block.kind === 'CMP_GT') return l > r;
      if (block.kind === 'CMP_LT') return l < r;
      if (block.kind === 'CMP_GE') return l >= r;
      if (block.kind === 'CMP_LE') return l <= r;
      return Math.abs(l - r) < 1e-6;
    }
    case 'SCALE_AI': {
      if (powerIn) {
        const counts = readPlcNum(mem, block.inAddr || 'IW256', symbolMap);
        const scaled = fc105Scale(counts, block.loLim ?? 0, block.hiLim ?? 100);
        writePlcValue(mem, block.outAddr || 'MD0', scaled, symbolMap);
      }
      return powerIn;
    }
  }
}

export function executeLadder(
  networks: LadderNetwork[],
  mem: PlcMemory,
  dtMs: number,
  symbolMap?: Record<string, string>
): PlcLadderLiveState {
  const energizedContacts: Record<string, boolean> = {};
  const energizedCoils: Record<string, boolean> = {};
  const energizedBlocks: Record<string, boolean> = {};

  for (const net of networks) {
    let rungPower = net.branches.length === 0;
    for (const branch of net.branches) {
      let branchOk = true;
      for (const c of branch) {
        const closed = evalContact(c, mem, symbolMap);
        const active = branchOk && closed;
        energizedContacts[c.id] = active;
        if (!closed) branchOk = false;
      }
      if (branchOk) rungPower = true;
    }

    const outPower = evalBlock(rungPower, net.block, mem, dtMs, symbolMap);
    energizedBlocks[net.id] = outPower;

    if (net.coil && net.coil.address.trim()) {
      const addr = net.coil.address.trim();
      if (net.coil.kind === 'COIL') {
        writePlcValue(mem, addr, outPower, symbolMap);
        energizedCoils[net.id] = outPower;
      } else if (net.coil.kind === 'SET') {
        if (outPower) writePlcValue(mem, addr, true, symbolMap);
        energizedCoils[net.id] = readPlcBool(mem, addr, symbolMap);
      } else if (net.coil.kind === 'RESET') {
        if (outPower) writePlcValue(mem, addr, false, symbolMap);
        energizedCoils[net.id] = outPower;
      }
    }
  }

  return { energizedContacts, energizedCoils, energizedBlocks };
}

export function ladderToScl(networks: LadderNetwork[]): string {
  const lines: string[] = [
    '// Exportado automáticamente desde editor Ladder (KOP) de CircuitMay',
    '',
  ];
  networks.forEach((net, idx) => {
    lines.push(`// ${net.title || `Segmento ${idx + 1}`}`);
    const branchExprs = net.branches
      .filter((b) => b.length > 0)
      .map((branch) => {
        const parts = branch.map((c) => {
          const a = c.address.trim() || 'M0.0';
          return c.kind === 'NC' ? `NOT ${a}` : a;
        });
        return parts.length > 1 ? `(${parts.join(' AND ')})` : parts[0];
      });
    let cond = branchExprs.length === 0 ? 'TRUE' : branchExprs.join(' OR ');

    const blk = net.block;
    if (blk && blk.kind !== 'NONE') {
      if (blk.kind === 'TON' || blk.kind === 'TOF') {
        const tName = (blk.name || 'T1').toUpperCase();
        lines.push(`${blk.kind}(NAME := ${tName}, IN := ${cond}, PT := T#${Math.round(blk.ptMs ?? 1000)}ms);`);
        cond = `${tName}.Q`;
      } else if (blk.kind === 'CTU') {
        const cName = (blk.name || 'C1').toUpperCase();
        lines.push(`CTU(NAME := ${cName}, CU := ${cond}, R := FALSE, PV := ${Math.round(blk.pv ?? 5)});`);
        cond = `${cName}.Q`;
      } else if (blk.kind.startsWith('CMP_')) {
        const opMap: Record<string, string> = {
          CMP_GT: '>',
          CMP_LT: '<',
          CMP_GE: '>=',
          CMP_LE: '<=',
          CMP_EQ: '=',
        };
        cond = `(${cond}) AND (${blk.leftAddr || 'IW256'} ${opMap[blk.kind]} ${blk.rightVal ?? 0})`;
      } else if (blk.kind === 'SCALE_AI') {
        lines.push(`IF ${cond} THEN`);
        lines.push(
          `  ${blk.outAddr || 'MD0'} := FC105(IN := ${blk.inAddr || 'IW256'}, LO_LIM := ${blk.loLim ?? 0}, HI_LIM := ${blk.hiLim ?? 100});`
        );
        lines.push('END_IF;');
      }
    }

    if (net.coil && net.coil.address.trim()) {
      const target = net.coil.address.trim();
      if (net.coil.kind === 'COIL') {
        lines.push(`${target} := ${cond};`);
      } else if (net.coil.kind === 'SET') {
        lines.push(`IF ${cond} THEN ${target} := TRUE; END_IF;`);
      } else if (net.coil.kind === 'RESET') {
        lines.push(`IF ${cond} THEN ${target} := FALSE; END_IF;`);
      }
    }
    lines.push('');
  });
  return lines.join('\n');
}
