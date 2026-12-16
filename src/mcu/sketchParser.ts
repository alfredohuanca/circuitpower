/**
 * Compilador AST seguro para sketches estilo Arduino C/C++ en CircuitMay.
 * No utiliza eval() ni new Function(); soporta #define, #include, tipos básicos,
 * setup()/loop(), funciones auxiliares, if/else, for, while, expresiones C y Serial.*.
 */

import type { McuBoardSpec } from './types';

export type McuExpr =
  | { kind: 'lit'; value: number | boolean | string }
  | { kind: 'var'; name: string }
  | { kind: 'unary'; op: string; expr: McuExpr }
  | { kind: 'update'; op: '++' | '--'; target: string; prefix: boolean }
  | { kind: 'assign'; op: string; target: string; expr: McuExpr }
  | { kind: 'binary'; op: string; left: McuExpr; right: McuExpr }
  | { kind: 'ternary'; cond: McuExpr; thenExpr: McuExpr; elseExpr: McuExpr }
  | { kind: 'call'; name: string; args: McuExpr[] };

export type McuStmt =
  | { kind: 'block'; body: McuStmt[] }
  | { kind: 'varDecl'; name: string; init?: McuExpr }
  | { kind: 'expr'; expr: McuExpr }
  | { kind: 'if'; cond: McuExpr; thenBranch: McuStmt; elseBranch?: McuStmt }
  | { kind: 'while'; cond: McuExpr; body: McuStmt }
  | { kind: 'for'; init?: McuStmt; cond?: McuExpr; post?: McuExpr; body: McuStmt }
  | { kind: 'return'; expr?: McuExpr }
  | { kind: 'break' }
  | { kind: 'continue' };

export interface McuFunctionDef {
  name: string;
  params: string[];
  body: McuStmt[];
}

export interface CompiledSketch {
  globals: { name: string; init?: McuExpr }[];
  functions: Record<string, McuFunctionDef>;
}

interface Token {
  type: 'ident' | 'number' | 'string' | 'op' | 'punct' | 'eof';
  value: string;
  numValue?: number;
  line: number;
}

const C_TYPE_KEYWORDS = new Set([
  'void',
  'int',
  'long',
  'short',
  'unsigned',
  'signed',
  'float',
  'double',
  'bool',
  'boolean',
  'byte',
  'char',
  'String',
  'uint8_t',
  'uint16_t',
  'uint32_t',
  'int8_t',
  'int16_t',
  'int32_t',
  'size_t',
]);

const C_QUALIFIERS = new Set(['const', 'static', 'volatile']);

export interface SketchTemplate {
  id: string;
  name: string;
  build: (ledPin: string, analogPin: string, pwmPin: string, dacPin?: string) => string;
}

export const MCU_SKETCH_TEMPLATES: SketchTemplate[] = [
  {
    id: 'blink',
    name: 'Blink + Monitor Serie',
    build: (ledPin) => `// Parpadeo de LED integrado con mensaje serie
#define LED_PIN ${ledPin}

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  Serial.println("CircuitMay MCU iniciado!");
}

void loop() {
  digitalWrite(LED_PIN, HIGH);
  Serial.println("LED ON");
  delay(20);
  digitalWrite(LED_PIN, LOW);
  Serial.println("LED OFF");
  delay(20);
}
`,
  },
  {
    id: 'button_pullup',
    name: 'Pulsador INPUT_PULLUP → LED',
    build: (ledPin, analogPin, pwmPin) => `// Lee botón conectado a GND usando resistencia pull-up interna
const int BTN_PIN = ${pwmPin !== ledPin ? pwmPin : analogPin};

void setup() {
  Serial.begin(115200);
  pinMode(BTN_PIN, INPUT_PULLUP);
  pinMode(${ledPin}, OUTPUT);
}

void loop() {
  int pressed = (digitalRead(BTN_PIN) == LOW);
  digitalWrite(${ledPin}, pressed ? HIGH : LOW);
  delay(10);
}
`,
  },
  {
    id: 'adc_pwm',
    name: 'ADC Analógico → PWM + Serie',
    build: (_ledPin, analogPin, pwmPin) => `// Lee potenciómetro/sensor en ${analogPin} y regula PWM en ${pwmPin}
void setup() {
  Serial.begin(115200);
  pinMode(${analogPin}, INPUT);
  pinMode(${pwmPin}, OUTPUT);
}

void loop() {
  int raw = analogRead(${analogPin});
  int pwm = map(raw, 0, 1023, 0, 255);
  analogWrite(${pwmPin}, constrain(pwm, 0, 255));
  Serial.print("ADC=");
  Serial.print(raw);
  Serial.print(" -> PWM=");
  Serial.println(pwm);
  delay(15);
}
`,
  },
  {
    id: 'hysteresis',
    name: 'Control On/Off con Histéresis',
    build: (ledPin, analogPin) => `// Termostato / presostato digital con banda muerta
void setup() {
  Serial.begin(115200);
  pinMode(${analogPin}, INPUT);
  pinMode(${ledPin}, OUTPUT);
}

void loop() {
  int val = analogRead(${analogPin});
  if (val > 650) {
    digitalWrite(${ledPin}, HIGH);
  } else if (val < 450) {
    digitalWrite(${ledPin}, LOW);
  }
  delay(10);
}
`,
  },
  {
    id: 'dac_sine',
    name: 'Generador Senoidal DAC / PWM',
    build: (ledPin, _analogPin, pwmPin, dacPin) => `// Genera onda senoidal en ${dacPin || pwmPin}
float fase = 0.0;

void setup() {
  Serial.begin(115200);
  pinMode(${dacPin || pwmPin}, OUTPUT);
  pinMode(${ledPin}, OUTPUT);
}

void loop() {
  int val = (int)(127.5 + 127.5 * sin(fase));
  ${dacPin ? `dacWrite(${dacPin}, val);` : `analogWrite(${pwmPin}, val);`}
  digitalWrite(${ledPin}, val > 128 ? HIGH : LOW);
  fase += 0.35;
  delay(5);
}
`,
  },
];

export function getDefaultSketchForBoard(spec: McuBoardSpec): string {
  if (spec.defaultSketch) return spec.defaultSketch;
  const analogPin = spec.pins.find((p) => p.caps.includes('analog'))?.id ?? spec.ledPin;
  const pwmPin = spec.pins.find((p) => p.caps.includes('pwm'))?.id ?? spec.ledPin;
  const dacPin = spec.pins.find((p) => p.caps.includes('dac'))?.id;
  void analogPin;
  void pwmPin;
  void dacPin;
  return MCU_SKETCH_TEMPLATES[0].build(spec.ledPin, analogPin, pwmPin, dacPin);
}

function preprocessSketch(raw: string): string {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const defines: [RegExp, string][] = [];
  const out: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('#include')) {
      out.push('');
      continue;
    }
    const defMatch = /^#define\s+([A-Za-z_][A-Za-z0-9_]*)\s+(.+)$/.exec(trimmed);
    if (defMatch) {
      const macroName = defMatch[1];
      const macroVal = defMatch[2].replace(/\/\/.*$/, '').trim();
      if (macroVal) {
        defines.push([new RegExp(`\\b${macroName}\\b`, 'g'), macroVal]);
      }
      out.push('');
      continue;
    }
    let processed = line;
    for (const [rx, val] of defines) {
      processed = processed.replace(rx, val);
    }
    out.push(processed);
  }
  return out.join('\n');
}

function tokenizeSketch(raw: string): Token[] {
  const src = preprocessSketch(raw);
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;

  while (i < src.length) {
    const ch = src[i];
    if (ch === '\n') {
      line++;
      i++;
      continue;
    }
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) {
        if (src[i] === '\n') line++;
        i++;
      }
      i += 2;
      continue;
    }
    // Cadena "..."
    if (ch === '"') {
      let end = i + 1;
      let buf = '';
      while (end < src.length && src[end] !== '"' && src[end] !== '\n') {
        if (src[end] === '\\' && end + 1 < src.length) {
          const esc = src[end + 1];
          if (esc === 'n') buf += '\n';
          else if (esc === 't') buf += '\t';
          else buf += esc;
          end += 2;
        } else {
          buf += src[end++];
        }
      }
      tokens.push({ type: 'string', value: buf, line });
      i = end + 1;
      continue;
    }
    // Caracter 'A'
    if (ch === "'") {
      const charVal = src[i + 1] ?? '';
      let end = i + 2;
      while (end < src.length && src[end] !== "'") end++;
      tokens.push({
        type: 'number',
        value: charVal,
        numValue: charVal.charCodeAt(0) || 0,
        line,
      });
      i = end + 1;
      continue;
    }
    // Operadores 2 caracteres
    const two = src.slice(i, i + 2);
    if (
      ['==', '!=', '<=', '>=', '&&', '||', '++', '--', '+=', '-=', '*=', '/=', '<<', '>>'].includes(
        two
      )
    ) {
      tokens.push({ type: 'op', value: two, line });
      i += 2;
      continue;
    }
    // Puntuación
    if ('(){}[];,:?'.includes(ch)) {
      tokens.push({ type: 'punct', value: ch, line });
      i++;
      continue;
    }
    // Operadores 1 carácter
    if ('+-*/%<>=!&|^~'.includes(ch)) {
      tokens.push({ type: 'op', value: ch, line });
      i++;
      continue;
    }
    // Números (hex, bin, decimal, float)
    if (/[0-9]/.test(ch)) {
      let end = i;
      if (src.slice(i, i + 2).toLowerCase() === '0x') {
        end += 2;
        while (end < src.length && /[0-9a-fA-F]/.test(src[end])) end++;
        const rawNum = src.slice(i, end);
        tokens.push({ type: 'number', value: rawNum, numValue: parseInt(rawNum, 16), line });
      } else if (src.slice(i, i + 2).toLowerCase() === '0b') {
        end += 2;
        while (end < src.length && /[01]/.test(src[end])) end++;
        const rawNum = src.slice(i, end);
        tokens.push({ type: 'number', value: rawNum, numValue: parseInt(rawNum.slice(2), 2), line });
      } else {
        while (end < src.length && /[0-9.]/.test(src[end])) end++;
        if (src[end]?.toLowerCase() === 'ul' || src[end]?.toLowerCase() === 'l' || src[end]?.toLowerCase() === 'f') {
          end++;
          if (src[end]?.toLowerCase() === 'l') end++;
        }
        const rawNum = src.slice(i, end);
        tokens.push({ type: 'number', value: rawNum, numValue: parseFloat(rawNum), line });
      }
      i = end;
      continue;
    }
    // Identificadores (incluye Serial.println o P1.0 si aplica con '.')
    if (/[A-Za-z_]/.test(ch)) {
      let end = i;
      while (end < src.length && /[A-Za-z0-9_.]/.test(src[end])) end++;
      const rawId = src.slice(i, end);
      tokens.push({ type: 'ident', value: rawId, line });
      i = end;
      continue;
    }

    throw new Error(`Línea ${line}: carácter inesperado '${ch}'`);
  }

  tokens.push({ type: 'eof', value: '', line });
  return tokens;
}

class SketchParser {
  private pos = 0;
  constructor(private readonly tokens: Token[]) {}

  private peek(off = 0): Token {
    return this.tokens[Math.min(this.tokens.length - 1, this.pos + off)];
  }

  private next(): Token {
    const t = this.peek();
    if (t.type !== 'eof') this.pos++;
    return t;
  }

  private matchOp(v: string): boolean {
    const t = this.peek();
    if ((t.type === 'op' || t.type === 'punct') && t.value === v) {
      this.pos++;
      return true;
    }
    return false;
  }

  private expect(v: string): void {
    if (!this.matchOp(v)) {
      const t = this.peek();
      throw new Error(`Línea ${t.line}: se esperaba '${v}' y se encontró '${t.value || 'EOF'}'`);
    }
  }

  private isTypeStart(off = 0): boolean {
    const t = this.peek(off);
    return t.type === 'ident' && (C_TYPE_KEYWORDS.has(t.value) || C_QUALIFIERS.has(t.value));
  }

  private consumeTypeSpec(): void {
    while (this.isTypeStart()) {
      this.next();
    }
    // Puntero o arreglo ignorado en firma
    if (this.matchOp('*')) {
      /* ok */
    }
  }

  parseProgram(): CompiledSketch {
    const globals: { name: string; init?: McuExpr }[] = [];
    const functions: Record<string, McuFunctionDef> = {};

    while (this.peek().type !== 'eof') {
      if (this.matchOp(';')) continue;
      this.consumeTypeSpec();
      const nameTok = this.peek();
      if (nameTok.type !== 'ident') {
        throw new Error(`Línea ${nameTok.line}: se esperaba identificador cerca de '${nameTok.value}'`);
      }
      const name = this.next().value;

      // ¿Es función?
      if (this.matchOp('(')) {
        const params: string[] = [];
        if (!this.matchOp(')')) {
          while (true) {
            this.consumeTypeSpec();
            if (this.peek().type === 'ident') {
              params.push(this.next().value);
            }
            if (this.matchOp(',')) continue;
            this.expect(')');
            break;
          }
        }
        const block = this.parseBlock();
        functions[name] = { name, params, body: block };
      } else {
        // Variable global (opcionalmente array [N] ignorando tamaño)
        if (this.matchOp('[')) {
          while (this.peek().type !== 'eof' && !this.matchOp(']')) this.next();
        }
        let init: McuExpr | undefined;
        if (this.matchOp('=')) {
          init = this.parseExpr();
        }
        this.expect(';');
        globals.push({ name, init });
      }
    }

    return { globals, functions };
  }

  private parseBlock(): McuStmt[] {
    this.expect('{');
    const stmts: McuStmt[] = [];
    while (this.peek().type !== 'eof' && !this.matchOp('}')) {
      stmts.push(this.parseStmt());
    }
    return stmts;
  }

  private parseStmt(): McuStmt {
    while (this.matchOp(';')) {
      return { kind: 'block', body: [] };
    }
    const t = this.peek();
    if (t.value === '{') {
      return { kind: 'block', body: this.parseBlock() };
    }
    if (t.type === 'ident' && t.value === 'if') {
      this.next();
      this.expect('(');
      const cond = this.parseExpr();
      this.expect(')');
      const thenBranch = this.parseStmt();
      let elseBranch: McuStmt | undefined;
      if (this.peek().type === 'ident' && this.peek().value === 'else') {
        this.next();
        elseBranch = this.parseStmt();
      }
      return { kind: 'if', cond, thenBranch, elseBranch };
    }
    if (t.type === 'ident' && t.value === 'while') {
      this.next();
      this.expect('(');
      const cond = this.parseExpr();
      this.expect(')');
      const body = this.parseStmt();
      return { kind: 'while', cond, body };
    }
    if (t.type === 'ident' && t.value === 'for') {
      this.next();
      this.expect('(');
      let init: McuStmt | undefined;
      if (!this.matchOp(';')) {
        if (this.isTypeStart()) {
          this.consumeTypeSpec();
          const vName = this.next().value;
          const vInit = this.matchOp('=') ? this.parseExpr() : undefined;
          init = { kind: 'varDecl', name: vName, init: vInit };
        } else {
          init = { kind: 'expr', expr: this.parseExpr() };
        }
        this.expect(';');
      }
      const cond = this.peek().value === ';' ? undefined : this.parseExpr();
      this.expect(';');
      const post = this.peek().value === ')' ? undefined : this.parseExpr();
      this.expect(')');
      const body = this.parseStmt();
      return { kind: 'for', init, cond, post, body };
    }
    if (t.type === 'ident' && t.value === 'return') {
      this.next();
      const expr = this.peek().value === ';' ? undefined : this.parseExpr();
      this.expect(';');
      return { kind: 'return', expr };
    }
    if (t.type === 'ident' && t.value === 'break') {
      this.next();
      this.expect(';');
      return { kind: 'break' };
    }
    if (t.type === 'ident' && t.value === 'continue') {
      this.next();
      this.expect(';');
      return { kind: 'continue' };
    }
    if (this.isTypeStart()) {
      this.consumeTypeSpec();
      const vName = this.next().value;
      const init = this.matchOp('=') ? this.parseExpr() : undefined;
      this.expect(';');
      return { kind: 'varDecl', name: vName, init };
    }

    const expr = this.parseExpr();
    this.expect(';');
    return { kind: 'expr', expr };
  }

  private parseExpr(): McuExpr {
    return this.parseAssign();
  }

  private parseAssign(): McuExpr {
    const left = this.parseTernary();
    const t = this.peek();
    if (t.type === 'op' && ['=', '+=', '-=', '*=', '/='].includes(t.value)) {
      if (left.kind !== 'var') {
        throw new Error(`Línea ${t.line}: lado izquierdo inválido en asignación`);
      }
      const op = this.next().value;
      const right = this.parseAssign();
      return { kind: 'assign', op, target: left.name, expr: right };
    }
    return left;
  }

  private parseTernary(): McuExpr {
    const cond = this.parseOr();
    if (this.matchOp('?')) {
      const thenExpr = this.parseExpr();
      this.expect(':');
      const elseExpr = this.parseTernary();
      return { kind: 'ternary', cond, thenExpr, elseExpr };
    }
    return cond;
  }

  private parseOr(): McuExpr {
    let left = this.parseAnd();
    while (this.matchOp('||')) {
      left = { kind: 'binary', op: '||', left, right: this.parseAnd() };
    }
    return left;
  }

  private parseAnd(): McuExpr {
    let left = this.parseBitOr();
    while (this.matchOp('&&')) {
      left = { kind: 'binary', op: '&&', left, right: this.parseBitOr() };
    }
    return left;
  }

  private parseBitOr(): McuExpr {
    let left = this.parseBitXor();
    while (this.matchOp('|')) {
      left = { kind: 'binary', op: '|', left, right: this.parseBitXor() };
    }
    return left;
  }

  private parseBitXor(): McuExpr {
    let left = this.parseBitAnd();
    while (this.matchOp('^')) {
      left = { kind: 'binary', op: '^', left, right: this.parseBitAnd() };
    }
    return left;
  }

  private parseBitAnd(): McuExpr {
    let left = this.parseEq();
    while (this.matchOp('&')) {
      left = { kind: 'binary', op: '&', left, right: this.parseEq() };
    }
    return left;
  }

  private parseEq(): McuExpr {
    let left = this.parseRel();
    while (this.peek().type === 'op' && ['==', '!='].includes(this.peek().value)) {
      const op = this.next().value;
      left = { kind: 'binary', op, left, right: this.parseRel() };
    }
    return left;
  }

  private parseRel(): McuExpr {
    let left = this.parseShift();
    while (this.peek().type === 'op' && ['<', '<=', '>', '>='].includes(this.peek().value)) {
      const op = this.next().value;
      left = { kind: 'binary', op, left, right: this.parseShift() };
    }
    return left;
  }

  private parseShift(): McuExpr {
    let left = this.parseAdd();
    while (this.peek().type === 'op' && ['<<', '>>'].includes(this.peek().value)) {
      const op = this.next().value;
      left = { kind: 'binary', op, left, right: this.parseAdd() };
    }
    return left;
  }

  private parseAdd(): McuExpr {
    let left = this.parseMul();
    while (this.peek().type === 'op' && ['+', '-'].includes(this.peek().value)) {
      const op = this.next().value;
      left = { kind: 'binary', op, left, right: this.parseMul() };
    }
    return left;
  }

  private parseMul(): McuExpr {
    let left = this.parseUnary();
    while (this.peek().type === 'op' && ['*', '/', '%'].includes(this.peek().value)) {
      const op = this.next().value;
      left = { kind: 'binary', op, left, right: this.parseUnary() };
    }
    return left;
  }

  private parseUnary(): McuExpr {
    const t = this.peek();
    if (t.type === 'op' && ['!', '-', '+', '~'].includes(t.value)) {
      const op = this.next().value;
      return { kind: 'unary', op, expr: this.parseUnary() };
    }
    if (t.type === 'op' && (t.value === '++' || t.value === '--')) {
      const op = this.next().value as '++' | '--';
      const inner = this.parsePrimary();
      if (inner.kind !== 'var') {
        throw new Error(`Línea ${t.line}: operando inválido para '${op}'`);
      }
      return { kind: 'update', op, target: inner.name, prefix: true };
    }
    const expr = this.parsePrimary();
    if (this.peek().type === 'op' && (this.peek().value === '++' || this.peek().value === '--')) {
      const op = this.next().value as '++' | '--';
      if (expr.kind === 'var') {
        return { kind: 'update', op, target: expr.name, prefix: false };
      }
    }
    return expr;
  }

  private parsePrimary(): McuExpr {
    const t = this.peek();
    if (t.type === 'number') {
      this.next();
      return { kind: 'lit', value: t.numValue ?? 0 };
    }
    if (t.type === 'string') {
      this.next();
      return { kind: 'lit', value: t.value };
    }
    // Cast estilo (int)(expr) o paréntesis (expr)
    if (this.matchOp('(')) {
      if (this.isTypeStart()) {
        this.consumeTypeSpec();
        this.expect(')');
        return this.parseUnary();
      }
      const expr = this.parseExpr();
      this.expect(')');
      return expr;
    }
    if (t.type === 'ident') {
      const name = this.next().value;
      if (name === 'true') return { kind: 'lit', value: true };
      if (name === 'false') return { kind: 'lit', value: false };
      if (this.matchOp('(')) {
        const args: McuExpr[] = [];
        if (!this.matchOp(')')) {
          while (true) {
            args.push(this.parseExpr());
            if (this.matchOp(',')) continue;
            this.expect(')');
            break;
          }
        }
        return { kind: 'call', name, args };
      }
      return { kind: 'var', name };
    }
    throw new Error(`Línea ${t.line}: expresión inválida '${t.value || 'EOF'}'`);
  }
}

export function compileMcuSketch(source: string): {
  program: CompiledSketch | null;
  errors: string[];
} {
  try {
    const tokens = tokenizeSketch(source);
    const parser = new SketchParser(tokens);
    const program = parser.parseProgram();
    return { program, errors: [] };
  } catch (err) {
    return {
      program: null,
      errors: [err instanceof Error ? err.message : String(err)],
    };
  }
}
