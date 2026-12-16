/**
 * Compilador e intérprete propio de texto estructurado SCL (IEC 61131-3 / TIA Portal / STEP 7).
 * No usa eval() ni new Function(); compila a un AST tipado y seguro dentro del Web Worker.
 */

import { fc105Scale, fc106Unscale } from './analog';
import {
  detectEdge,
  readPlcBool,
  readPlcNum,
  readPlcValue,
  stepCounterBlock,
  stepTimerBlock,
  writePlcValue,
} from './memory';
import type { PlcMemory } from './types';

export type SclExpr =
  | { kind: 'lit'; value: number | boolean }
  | { kind: 'var'; name: string }
  | { kind: 'unary'; op: 'NOT' | '-'; expr: SclExpr }
  | { kind: 'binary'; op: string; left: SclExpr; right: SclExpr }
  | { kind: 'call'; name: string; args: { param?: string; expr: SclExpr }[] };

export type SclStmt =
  | { kind: 'assign'; target: string; expr: SclExpr }
  | {
      kind: 'if';
      branches: { cond: SclExpr; body: SclStmt[] }[];
      elseBody: SclStmt[];
    }
  | { kind: 'call'; name: string; args: { param?: string; expr: SclExpr }[] };

interface Token {
  type: 'ident' | 'number' | 'bool' | 'time' | 'op' | 'punct' | 'eof';
  value: string;
  numValue?: number;
  line: number;
}

export const DEFAULT_SCL_PROGRAM = `// Programa SCL compatible IEC 61131-3 (STEP 7 / TIA Portal)
// Usa direcciones (%I0.0, %Q0.0, %IW256, %QW256) o tus nombres simbólicos.

// Marcha / Paro con enclavamiento en Q0.0
Q0.0 := (I0.0 OR Q0.0) AND NOT I0.1;

// Temporizador TON T1 de 2 segundos para Q0.1
T1(IN := Q0.0, PT := T#2s);
Q0.1 := T1.Q;

// Escalado analógico 4-20 mA (IW256 -> 0..400 bar en MD0)
MD0 := FC105(IN := IW256, LO_LIM := 0.0, HI_LIM := 400.0);
`;

export function parseTimeLiteralMs(raw: string): number {
  const body = raw.replace(/^(S5T|T)#/i, '').toLowerCase();
  let total = 0;
  const regex = /(\d+(?:\.\d+)?)(ms|s|m|h|d)/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(body)) !== null) {
    const val = parseFloat(m[1]);
    const unit = m[2];
    if (unit === 'ms') total += val;
    else if (unit === 's') total += val * 1000;
    else if (unit === 'm') total += val * 60000;
    else if (unit === 'h') total += val * 3600000;
    else if (unit === 'd') total += val * 86400000;
  }
  return total;
}

function stripHeaderBoilerplate(src: string): string {
  const lines = src.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let inVarBlock = false;
  for (const line of lines) {
    const trim = line.trim();
    const upper = trim.toUpperCase();
    if (
      upper.startsWith('ORGANIZATION_BLOCK') ||
      upper.startsWith('FUNCTION_BLOCK') ||
      upper.startsWith('FUNCTION ') ||
      upper.startsWith('TITLE') ||
      upper.startsWith('VERSION') ||
      upper.startsWith('{') ||
      upper === 'BEGIN' ||
      upper.startsWith('END_ORGANIZATION_BLOCK') ||
      upper.startsWith('END_FUNCTION_BLOCK') ||
      upper === 'END_FUNCTION'
    ) {
      continue;
    }
    if (/^VAR(_INPUT|_OUTPUT|_IN_OUT|_TEMP)?\b/.test(upper)) {
      inVarBlock = true;
      continue;
    }
    if (upper === 'END_VAR') {
      inVarBlock = false;
      continue;
    }
    if (inVarBlock) continue;
    out.push(line);
  }
  return out.join('\n');
}

function tokenize(source: string): Token[] {
  const clean = stripHeaderBoilerplate(source);
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;

  while (i < clean.length) {
    const ch = clean[i];
    if (ch === '\n') {
      line++;
      i++;
      continue;
    }
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    // Comentario //
    if (ch === '/' && clean[i + 1] === '/') {
      while (i < clean.length && clean[i] !== '\n') i++;
      continue;
    }
    // Comentario (* ... *)
    if (ch === '(' && clean[i + 1] === '*') {
      i += 2;
      while (i < clean.length && !(clean[i] === '*' && clean[i + 1] === ')')) {
        if (clean[i] === '\n') line++;
        i++;
      }
      i += 2;
      continue;
    }
    // Símbolo entre comillas "..."
    if (ch === '"') {
      let end = i + 1;
      while (end < clean.length && clean[end] !== '"' && clean[end] !== '\n') end++;
      const sym = clean.slice(i + 1, end);
      tokens.push({ type: 'ident', value: sym, line });
      i = end + 1;
      continue;
    }
    // Literales de tiempo T#... o S5T#...
    if (
      (clean.slice(i, i + 2).toUpperCase() === 'T#' ||
        clean.slice(i, i + 4).toUpperCase() === 'S5T#') &&
      (i === 0 || !/[A-Za-z0-9_]/.test(clean[i - 1]))
    ) {
      let end = i;
      while (end < clean.length && /[A-Za-z0-9#._]/.test(clean[end])) end++;
      const raw = clean.slice(i, end);
      tokens.push({ type: 'time', value: raw, numValue: parseTimeLiteralMs(raw), line });
      i = end;
      continue;
    }
    // Operadores dobles
    const two = clean.slice(i, i + 2);
    if (two === ':=' || two === '<=' || two === '>=' || two === '<>' || two === '=>') {
      tokens.push({ type: 'op', value: two, line });
      i += 2;
      continue;
    }
    // Puntuación
    if ('();:,'.includes(ch)) {
      tokens.push({ type: 'punct', value: ch, line });
      i++;
      continue;
    }
    // Operadores simples
    if ('+-*/=<>'.includes(ch)) {
      tokens.push({ type: 'op', value: ch, line });
      i++;
      continue;
    }
    // Números (incluye negativos manejados por unario)
    if (/[0-9]/.test(ch)) {
      let end = i;
      while (end < clean.length && /[0-9.]/.test(clean[end])) end++;
      const raw = clean.slice(i, end);
      tokens.push({ type: 'number', value: raw, numValue: parseFloat(raw), line });
      i = end;
      continue;
    }
    // Direcciones (%I0.0, DB1.DBX0.0, T1.Q) e identificadores
    if (ch === '%' || /[A-Za-z_]/.test(ch)) {
      let end = i;
      while (end < clean.length && /[A-Za-z0-9_.%]/.test(clean[end])) end++;
      const raw = clean.slice(i, end);
      const upper = raw.toUpperCase();
      if (upper === 'TRUE' || upper === 'FALSE') {
        tokens.push({ type: 'bool', value: upper, line });
      } else {
        tokens.push({ type: 'ident', value: raw, line });
      }
      i = end;
      continue;
    }

    throw new Error(`Línea ${line}: carácter inesperado '${ch}'`);
  }

  tokens.push({ type: 'eof', value: '', line });
  return tokens;
}

class Parser {
  private pos = 0;
  constructor(private readonly tokens: Token[]) {}

  private peek(offset = 0): Token {
    return this.tokens[Math.min(this.tokens.length - 1, this.pos + offset)];
  }

  private next(): Token {
    const t = this.peek();
    if (t.type !== 'eof') this.pos++;
    return t;
  }

  private matchWord(word: string): boolean {
    const t = this.peek();
    if (t.type === 'ident' && t.value.toUpperCase() === word) {
      this.pos++;
      return true;
    }
    return false;
  }

  private matchOp(op: string): boolean {
    const t = this.peek();
    if ((t.type === 'op' || t.type === 'punct') && t.value === op) {
      this.pos++;
      return true;
    }
    return false;
  }

  private expectOp(op: string): void {
    if (!this.matchOp(op)) {
      const t = this.peek();
      throw new Error(`Línea ${t.line}: se esperaba '${op}' y se encontró '${t.value || 'EOF'}'`);
    }
  }

  parseProgram(): SclStmt[] {
    const stmts: SclStmt[] = [];
    while (this.peek().type !== 'eof') {
      if (this.matchOp(';')) continue;
      stmts.push(this.parseStmt());
    }
    return stmts;
  }

  private parseStmt(): SclStmt {
    if (this.matchWord('IF')) {
      return this.parseIf();
    }
    const tok = this.peek();
    if (tok.type !== 'ident') {
      throw new Error(`Línea ${tok.line}: sentencia inválida cerca de '${tok.value || 'EOF'}'`);
    }
    const name = this.next().value;
    if (this.matchOp('(')) {
      const args = this.parseArgList();
      this.expectOp(';');
      return { kind: 'call', name, args };
    }
    if (this.matchOp(':=')) {
      const expr = this.parseExpr();
      this.expectOp(';');
      return { kind: 'assign', target: name, expr };
    }
    throw new Error(`Línea ${tok.line}: se esperaba ':=' o '(' después de '${name}'`);
  }

  private parseIf(): SclStmt {
    const branches: { cond: SclExpr; body: SclStmt[] }[] = [];
    const firstCond = this.parseExpr();
    if (!this.matchWord('THEN')) {
      throw new Error(`Línea ${this.peek().line}: se esperaba THEN en sentencia IF`);
    }
    branches.push({
      cond: firstCond,
      body: this.parseBlockUntil(['ELSIF', 'ELSE', 'END_IF']),
    });
    while (this.matchWord('ELSIF')) {
      const cond = this.parseExpr();
      if (!this.matchWord('THEN')) {
        throw new Error(`Línea ${this.peek().line}: se esperaba THEN después de ELSIF`);
      }
      branches.push({
        cond,
        body: this.parseBlockUntil(['ELSIF', 'ELSE', 'END_IF']),
      });
    }
    let elseBody: SclStmt[] = [];
    if (this.matchWord('ELSE')) {
      elseBody = this.parseBlockUntil(['END_IF']);
    }
    if (!this.matchWord('END_IF')) {
      throw new Error(`Línea ${this.peek().line}: falta END_IF`);
    }
    this.matchOp(';');
    return { kind: 'if', branches, elseBody };
  }

  private parseBlockUntil(stopWords: string[]): SclStmt[] {
    const body: SclStmt[] = [];
    while (this.peek().type !== 'eof') {
      const t = this.peek();
      if (t.type === 'ident' && stopWords.includes(t.value.toUpperCase())) {
        break;
      }
      if (this.matchOp(';')) continue;
      body.push(this.parseStmt());
    }
    return body;
  }

  private parseArgList(): { param?: string; expr: SclExpr }[] {
    const args: { param?: string; expr: SclExpr }[] = [];
    if (this.matchOp(')')) return args;
    while (true) {
      const t0 = this.peek(0);
      const t1 = this.peek(1);
      if (t0.type === 'ident' && (t1.value === ':=' || t1.value === '=>')) {
        const param = this.next().value.toUpperCase();
        this.next();
        const expr = this.parseExpr();
        args.push({ param, expr });
      } else {
        args.push({ expr: this.parseExpr() });
      }
      if (this.matchOp(',')) continue;
      this.expectOp(')');
      break;
    }
    return args;
  }

  private parseExpr(): SclExpr {
    return this.parseOr();
  }

  private parseOr(): SclExpr {
    let left = this.parseXor();
    while (this.matchWord('OR')) {
      left = { kind: 'binary', op: 'OR', left, right: this.parseXor() };
    }
    return left;
  }

  private parseXor(): SclExpr {
    let left = this.parseAnd();
    while (this.matchWord('XOR')) {
      left = { kind: 'binary', op: 'XOR', left, right: this.parseAnd() };
    }
    return left;
  }

  private parseAnd(): SclExpr {
    let left = this.parseCmp();
    while (this.matchWord('AND') || this.matchOp('&')) {
      left = { kind: 'binary', op: 'AND', left, right: this.parseCmp() };
    }
    return left;
  }

  private parseCmp(): SclExpr {
    let left = this.parseAdd();
    const ops = ['=', '<>', '<', '<=', '>', '>='];
    while (this.peek().type === 'op' && ops.includes(this.peek().value)) {
      const op = this.next().value;
      left = { kind: 'binary', op, left, right: this.parseAdd() };
    }
    return left;
  }

  private parseAdd(): SclExpr {
    let left = this.parseMul();
    while (this.peek().type === 'op' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.next().value;
      left = { kind: 'binary', op, left, right: this.parseMul() };
    }
    return left;
  }

  private parseMul(): SclExpr {
    let left = this.parseUnary();
    while (
      (this.peek().type === 'op' && (this.peek().value === '*' || this.peek().value === '/')) ||
      (this.peek().type === 'ident' && this.peek().value.toUpperCase() === 'MOD')
    ) {
      const op = this.next().value.toUpperCase();
      left = { kind: 'binary', op, left, right: this.parseUnary() };
    }
    return left;
  }

  private parseUnary(): SclExpr {
    if (this.matchWord('NOT')) {
      return { kind: 'unary', op: 'NOT', expr: this.parseUnary() };
    }
    if (this.matchOp('-')) {
      return { kind: 'unary', op: '-', expr: this.parseUnary() };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): SclExpr {
    const t = this.peek();
    if (t.type === 'bool') {
      this.next();
      return { kind: 'lit', value: t.value === 'TRUE' };
    }
    if (t.type === 'number' || t.type === 'time') {
      this.next();
      return { kind: 'lit', value: t.numValue ?? 0 };
    }
    if (this.matchOp('(')) {
      const expr = this.parseExpr();
      this.expectOp(')');
      return expr;
    }
    if (t.type === 'ident') {
      const name = this.next().value;
      if (this.matchOp('(')) {
        const args = this.parseArgList();
        return { kind: 'call', name, args };
      }
      return { kind: 'var', name };
    }
    throw new Error(`Línea ${t.line}: expresión inválida '${t.value || 'EOF'}'`);
  }
}

export function compileScl(source: string): { ast: SclStmt[]; errors: string[] } {
  try {
    const tokens = tokenize(source);
    const parser = new Parser(tokens);
    return { ast: parser.parseProgram(), errors: [] };
  } catch (err) {
    return { ast: [], errors: [err instanceof Error ? err.message : String(err)] };
  }
}

function toBool(v: number | boolean): boolean {
  return typeof v === 'boolean' ? v : v !== 0;
}

function toNum(v: number | boolean): number {
  return typeof v === 'boolean' ? (v ? 1 : 0) : v;
}

function evalExpr(
  expr: SclExpr,
  mem: PlcMemory,
  dtMs: number,
  symbolMap?: Record<string, string>
): number | boolean {
  switch (expr.kind) {
    case 'lit':
      return expr.value;
    case 'var':
      return readPlcValue(mem, expr.name, symbolMap);
    case 'unary': {
      const val = evalExpr(expr.expr, mem, dtMs, symbolMap);
      return expr.op === 'NOT' ? !toBool(val) : -toNum(val);
    }
    case 'binary': {
      const l = evalExpr(expr.left, mem, dtMs, symbolMap);
      const r = evalExpr(expr.right, mem, dtMs, symbolMap);
      switch (expr.op) {
        case 'OR':
          return toBool(l) || toBool(r);
        case 'XOR':
          return toBool(l) !== toBool(r);
        case 'AND':
          return toBool(l) && toBool(r);
        case '=':
          return typeof l === 'boolean' || typeof r === 'boolean'
            ? toBool(l) === toBool(r)
            : Math.abs(toNum(l) - toNum(r)) < 1e-6;
        case '<>':
          return typeof l === 'boolean' || typeof r === 'boolean'
            ? toBool(l) !== toBool(r)
            : Math.abs(toNum(l) - toNum(r)) >= 1e-6;
        case '<':
          return toNum(l) < toNum(r);
        case '<=':
          return toNum(l) <= toNum(r);
        case '>':
          return toNum(l) > toNum(r);
        case '>=':
          return toNum(l) >= toNum(r);
        case '+':
          return toNum(l) + toNum(r);
        case '-':
          return toNum(l) - toNum(r);
        case '*':
          return toNum(l) * toNum(r);
        case '/': {
          const den = toNum(r);
          return Math.abs(den) < 1e-12 ? 0 : toNum(l) / den;
        }
        case 'MOD': {
          const den = toNum(r);
          return Math.abs(den) < 1 ? 0 : Math.trunc(toNum(l)) % Math.trunc(den);
        }
        default:
          return 0;
      }
    }
    case 'call':
      return evalFuncCall(expr.name, expr.args, mem, dtMs, symbolMap);
  }
}

function getArg(
  args: { param?: string; expr: SclExpr }[],
  names: string[],
  posIdx: number,
  mem: PlcMemory,
  dtMs: number,
  symbolMap?: Record<string, string>
): number | boolean | undefined {
  const byName = args.find((a) => a.param && names.includes(a.param));
  if (byName) return evalExpr(byName.expr, mem, dtMs, symbolMap);
  if (args[posIdx]) return evalExpr(args[posIdx].expr, mem, dtMs, symbolMap);
  return undefined;
}

function evalFuncCall(
  rawName: string,
  args: { param?: string; expr: SclExpr }[],
  mem: PlcMemory,
  dtMs: number,
  symbolMap?: Record<string, string>
): number | boolean {
  const name = rawName.toUpperCase();
  if (name === 'ABS') return Math.abs(toNum(getArg(args, ['IN', 'X'], 0, mem, dtMs, symbolMap) ?? 0));
  if (name === 'MIN') {
    const a = toNum(getArg(args, ['IN1'], 0, mem, dtMs, symbolMap) ?? 0);
    const b = toNum(getArg(args, ['IN2'], 1, mem, dtMs, symbolMap) ?? 0);
    return Math.min(a, b);
  }
  if (name === 'MAX') {
    const a = toNum(getArg(args, ['IN1'], 0, mem, dtMs, symbolMap) ?? 0);
    const b = toNum(getArg(args, ['IN2'], 1, mem, dtMs, symbolMap) ?? 0);
    return Math.max(a, b);
  }
  if (name === 'LIMIT') {
    const mn = toNum(getArg(args, ['MN', 'MIN'], 0, mem, dtMs, symbolMap) ?? 0);
    const inv = toNum(getArg(args, ['IN'], 1, mem, dtMs, symbolMap) ?? 0);
    const mx = toNum(getArg(args, ['MX', 'MAX'], 2, mem, dtMs, symbolMap) ?? 100);
    return Math.max(mn, Math.min(mx, inv));
  }
  if (name === 'NORM_X') {
    const mn = toNum(getArg(args, ['MIN'], 0, mem, dtMs, symbolMap) ?? 0);
    const val = toNum(getArg(args, ['VALUE', 'IN'], 1, mem, dtMs, symbolMap) ?? 0);
    const mx = toNum(getArg(args, ['MAX'], 2, mem, dtMs, symbolMap) ?? 27648);
    const span = mx - mn;
    return Math.abs(span) < 1e-9 ? 0 : (val - mn) / span;
  }
  if (name === 'SCALE_X') {
    const mn = toNum(getArg(args, ['MIN'], 0, mem, dtMs, symbolMap) ?? 0);
    const val = toNum(getArg(args, ['VALUE', 'IN'], 1, mem, dtMs, symbolMap) ?? 0);
    const mx = toNum(getArg(args, ['MAX'], 2, mem, dtMs, symbolMap) ?? 100);
    return mn + val * (mx - mn);
  }
  if (name === 'FC105' || name === 'SCALE') {
    const inv = toNum(getArg(args, ['IN'], 0, mem, dtMs, symbolMap) ?? 0);
    const lo = toNum(getArg(args, ['LO_LIM', 'MIN'], 1, mem, dtMs, symbolMap) ?? 0);
    const hi = toNum(getArg(args, ['HI_LIM', 'MAX'], 2, mem, dtMs, symbolMap) ?? 100);
    return fc105Scale(inv, lo, hi);
  }
  if (name === 'FC106' || name === 'UNSCALE') {
    const inv = toNum(getArg(args, ['IN'], 0, mem, dtMs, symbolMap) ?? 0);
    const lo = toNum(getArg(args, ['LO_LIM', 'MIN'], 1, mem, dtMs, symbolMap) ?? 0);
    const hi = toNum(getArg(args, ['HI_LIM', 'MAX'], 2, mem, dtMs, symbolMap) ?? 100);
    return fc106Unscale(inv, lo, hi);
  }
  if (name === 'INT_TO_REAL' || name === 'REAL_TO_INT') {
    const v = toNum(getArg(args, ['IN'], 0, mem, dtMs, symbolMap) ?? 0);
    return name === 'REAL_TO_INT' ? Math.round(v) : v;
  }

  // Llamadas de instancia T1(IN:=..., PT:=...), C1(CU:=..., R:=..., PV:=...) o bloque TON/TOF/TP/CTU/CTD
  if (name === 'TON' || name === 'TOF' || name === 'TP' || /^T\d+$/.test(name)) {
    const kind: 'TON' | 'TOF' | 'TP' =
      name === 'TOF' ? 'TOF' : name === 'TP' ? 'TP' : 'TON';
    const instArg = args.find((a) => a.param === 'NAME' || a.param === 'TIMER');
    const instName =
      instArg && instArg.expr.kind === 'var'
        ? instArg.expr.name.toUpperCase()
        : /^T\d+$/.test(name)
          ? name
          : 'T1';
    const inVal = toBool(getArg(args, ['IN'], 0, mem, dtMs, symbolMap) ?? false);
    const ptVal = toNum(getArg(args, ['PT'], 1, mem, dtMs, symbolMap) ?? 1000);
    const res = stepTimerBlock(mem, instName, kind, inVal, ptVal, dtMs);
    const qOut = args.find((a) => a.param === 'Q' && a.expr.kind === 'var');
    if (qOut && qOut.expr.kind === 'var') writePlcValue(mem, qOut.expr.name, res.q, symbolMap);
    return res.q;
  }

  if (name === 'CTU' || name === 'CTD' || /^C\d+$/.test(name)) {
    const kind: 'CTU' | 'CTD' = name === 'CTD' ? 'CTD' : 'CTU';
    const instArg = args.find((a) => a.param === 'NAME' || a.param === 'COUNTER');
    const instName =
      instArg && instArg.expr.kind === 'var'
        ? instArg.expr.name.toUpperCase()
        : /^C\d+$/.test(name)
          ? name
          : 'C1';
    const pulse = toBool(getArg(args, ['CU', 'CD', 'IN'], 0, mem, dtMs, symbolMap) ?? false);
    const rst = toBool(getArg(args, ['R', 'LD', 'RESET'], 1, mem, dtMs, symbolMap) ?? false);
    const pv = toNum(getArg(args, ['PV'], 2, mem, dtMs, symbolMap) ?? 1);
    const res = stepCounterBlock(mem, instName, kind, pulse, rst, pv);
    return res.q;
  }

  if (name === 'R_TRIG' || name === 'F_TRIG') {
    const instArg = args.find((a) => a.param === 'NAME');
    const edgeName =
      instArg && instArg.expr.kind === 'var'
        ? `${name}_${instArg.expr.name}`
        : `${name}_${args[0]?.expr.kind === 'var' ? args[0].expr.name : '0'}`;
    const clk = toBool(getArg(args, ['CLK', 'IN'], 0, mem, dtMs, symbolMap) ?? false);
    return detectEdge(mem, edgeName, clk, name === 'R_TRIG');
  }

  return 0;
}

function execStmts(
  stmts: SclStmt[],
  mem: PlcMemory,
  dtMs: number,
  symbolMap?: Record<string, string>
): void {
  for (const s of stmts) {
    if (s.kind === 'assign') {
      const val = evalExpr(s.expr, mem, dtMs, symbolMap);
      writePlcValue(mem, s.target, val, symbolMap);
    } else if (s.kind === 'call') {
      evalFuncCall(s.name, s.args, mem, dtMs, symbolMap);
    } else if (s.kind === 'if') {
      let matched = false;
      for (const b of s.branches) {
        if (toBool(evalExpr(b.cond, mem, dtMs, symbolMap))) {
          execStmts(b.body, mem, dtMs, symbolMap);
          matched = true;
          break;
        }
      }
      if (!matched && s.elseBody.length > 0) {
        execStmts(s.elseBody, mem, dtMs, symbolMap);
      }
    }
  }
}

export function executeScl(
  ast: SclStmt[],
  mem: PlcMemory,
  dtMs: number,
  symbolMap?: Record<string, string>
): void {
  execStmts(ast, mem, dtMs, symbolMap);
  // helper imports kept used for callers querying directly
  void readPlcBool;
  void readPlcNum;
}
