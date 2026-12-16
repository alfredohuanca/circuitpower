/**
 * Importadores y exportadores para STEP 7 / TIA Portal:
 * - Limpieza de fuentes .scl
 * - Transpilador AWL/STL clásico (S7-300/400) -> SCL ejecutable
 * - Importador de tabla de variables .csv / .sdf
 * - Exportador .scl listo para TIA Portal / STEP 7
 */

import { normalizePlcAddress } from './layout';
import type { PlcTag } from './types';

export function importSclSource(raw: string): { code: string; warnings: string[] } {
  const warnings: string[] = [];
  const normalized = raw.replace(/\r\n/g, '\n');
  if (/REGION\s+/i.test(normalized)) {
    warnings.push('Se eliminaron directivas REGION / END_REGION propias de TIA Portal.');
  }
  const code = normalized
    .replace(/^\s*REGION\b.*$/gim, '')
    .replace(/^\s*END_REGION\b.*$/gim, '')
    .trim();
  return { code, warnings };
}

function normOperand(raw: string): string {
  return raw
    .trim()
    .replace(/^"(.+)"$/, '"$1"')
    .replace(/^%/, '');
}

function normalizeS5OrIecTime(raw: string): string {
  const up = raw.trim().toUpperCase();
  if (up.startsWith('S5T#')) return `T#${up.slice(4).toLowerCase()}`;
  if (up.startsWith('T#')) return `T#${up.slice(2).toLowerCase()}`;
  return 'T#1s';
}

/**
 * Transpila un subconjunto práctico de AWL/STL de STEP 7 (S7-300/400) a SCL.
 */
export function transpileAwlToScl(raw: string): { scl: string; warnings: string[] } {
  const warnings: string[] = [];
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = ['// Transpilado desde AWL/STL (STEP 7 S7-300/400) a SCL', ''];

  let exprParts: string[] = [];
  let inOrMode = false;
  let pendingAccu = '';
  let lastTimePreset = 'T#1s';
  let netCounter = 1;

  const flushWarning = (lineNum: number, txt: string) => {
    warnings.push(`Línea ${lineNum}: instrucción AWL '${txt}' omitida o simplificada.`);
  };

  const pushLogicTerm = (term: string, kind: 'AND' | 'OR') => {
    if (exprParts.length === 0) {
      exprParts.push(term);
      inOrMode = kind === 'OR';
    } else if (kind === 'OR' || inOrMode) {
      exprParts.push(`OR ${term}`);
      inOrMode = false;
    } else {
      exprParts.push(`AND ${term}`);
    }
  };

  lines.forEach((origLine, idx) => {
    const lineNoComment = origLine.replace(/\/\/.*$/, '').trim();
    if (!lineNoComment) return;
    const upper = lineNoComment.toUpperCase();
    if (
      upper.startsWith('ORGANIZATION_BLOCK') ||
      upper.startsWith('FUNCTION') ||
      upper.startsWith('TITLE') ||
      upper.startsWith('VERSION') ||
      upper.startsWith('BEGIN') ||
      upper.startsWith('END_') ||
      upper.startsWith('VAR')
    ) {
      return;
    }
    if (upper.startsWith('NETWORK')) {
      out.push(`// --- Network ${netCounter++} ---`);
      exprParts = [];
      return;
    }

    // Separar opcode y operando
    const m = /^([A-Z0-9_()=<>+\-*/]+)(?:\s+(.*))?$/i.exec(lineNoComment);
    if (!m) return;
    const op = m[1].toUpperCase();
    const arg = (m[2] ?? '').trim();

    if (op === 'A' || op === 'U') {
      pushLogicTerm(normOperand(arg), 'AND');
    } else if (op === 'AN' || op === 'UN') {
      pushLogicTerm(`NOT ${normOperand(arg)}`, 'AND');
    } else if (op === 'O') {
      if (!arg) {
        if (exprParts.length > 0) exprParts.push('OR');
      } else {
        pushLogicTerm(normOperand(arg), 'OR');
      }
    } else if (op === 'ON') {
      pushLogicTerm(`NOT ${normOperand(arg)}`, 'OR');
    } else if (op === 'A(' || op === 'U(') {
      pushLogicTerm('(', 'AND');
    } else if (op === 'O(') {
      if (exprParts.length > 0) exprParts.push('OR (');
      else exprParts.push('(');
    } else if (op === ')') {
      exprParts.push(')');
    } else if (op === '=') {
      const cond = exprParts.join(' ').replace(/\(\s+(AND|OR)\s+/g, '(') || 'FALSE';
      out.push(`${normOperand(arg)} := ${cond};`);
      exprParts = [];
    } else if (op === 'S') {
      const cond = exprParts.join(' ') || 'FALSE';
      out.push(`IF ${cond} THEN ${normOperand(arg)} := TRUE; END_IF;`);
      exprParts = [];
    } else if (op === 'R') {
      const cond = exprParts.join(' ') || 'FALSE';
      out.push(`IF ${cond} THEN ${normOperand(arg)} := FALSE; END_IF;`);
      exprParts = [];
    } else if (op === 'L') {
      if (/^(S5T|T)#/i.test(arg)) {
        lastTimePreset = normalizeS5OrIecTime(arg);
      } else {
        pendingAccu = normOperand(arg);
      }
    } else if (op === 'T') {
      if (pendingAccu) {
        out.push(`${normOperand(arg)} := ${pendingAccu};`);
      }
    } else if (op === 'SD' || op === 'SE') {
      const tName = normOperand(arg).toUpperCase();
      const cond = exprParts.join(' ') || 'FALSE';
      out.push(`TON(NAME := ${tName}, IN := ${cond}, PT := ${lastTimePreset});`);
      exprParts = [];
    } else if (op === 'SF') {
      const tName = normOperand(arg).toUpperCase();
      const cond = exprParts.join(' ') || 'FALSE';
      out.push(`TOF(NAME := ${tName}, IN := ${cond}, PT := ${lastTimePreset});`);
      exprParts = [];
    } else if (op === '>I' || op === '<I' || op === '>=I' || op === '<=I' || op === '==I') {
      const cmpOp = op === '==I' ? '=' : op.slice(0, -1);
      pushLogicTerm(`(${pendingAccu || '0'} ${cmpOp} ${normOperand(arg || '0')})`, 'AND');
    } else {
      flushWarning(idx + 1, lineNoComment);
    }
  });

  return { scl: out.join('\n'), warnings };
}

export function importTagTableCsv(raw: string): PlcTag[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const tags: PlcTag[] = [];
  for (const line of lines) {
    const clean = line.trim();
    if (!clean || clean.startsWith('#')) continue;
    const sep = clean.includes(';') ? ';' : ',';
    const cols = clean.split(sep).map((c) => c.trim().replace(/^"|"$/g, ''));
    if (cols.length < 2) continue;
    const headerCheck = cols[0].toLowerCase();
    if (headerCheck === 'name' || headerCheck === 'nombre' || headerCheck === 'symbol') continue;
    const symbol = cols[0];
    const address = normalizePlcAddress(cols[1]);
    if (!symbol || !address) continue;
    const rawType = (cols[2] ?? '').toUpperCase();
    const dataType: PlcTag['dataType'] =
      rawType.includes('REAL') || address.startsWith('MD')
        ? 'REAL'
        : rawType.includes('INT') || rawType.includes('WORD') || address.startsWith('IW') || address.startsWith('QW') || address.startsWith('MW')
          ? 'INT'
          : 'BOOL';
    tags.push({ symbol, address, dataType });
  }
  return tags;
}

export function exportSclForSiemens(name: string, sclCode: string, tags: PlcTag[]): string {
  const header = [
    `ORGANIZATION_BLOCK "OB1_${name.replace(/[^A-Za-z0-9_]/g, '_')}"`,
    'TITLE = "Exportado desde CircuitMay IEC 61131-3"',
    '{ S7_Optimized_Access := \'FALSE\' }',
    'VERSION : 0.1',
    '// Tabla de símbolos de referencia:',
    ...tags.map((t) => `//   "${t.symbol}" : ${t.dataType} @ %${t.address}`),
    'BEGIN',
    sclCode.trim(),
    'END_ORGANIZATION_BLOCK',
    '',
  ];
  return header.join('\n');
}
