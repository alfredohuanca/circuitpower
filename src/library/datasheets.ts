/**
 * Hojas de Datos / Manuales Técnicos para los dispositivos industriales de CircuitMay.
 * Redacción original en español enfocada en diagnóstico eléctrico, pinout, calibración
 * y pruebas dentro del simulador.
 */

import type { ComponentDefinition } from '../core/types';
import { getMcuBoardSpec } from '../mcu/boards';

export interface DatasheetPinRow {
  pin: string;
  wireColor?: string;
  colorHex?: string;
  signal: string;
  measurable: string;
}

export interface DatasheetSpecRow {
  label: string;
  value: string;
}

export interface DatasheetCurveRow {
  physical: string;
  electrical: string;
  note?: string;
}

export interface ComponentDatasheet {
  defId: string;
  title: string;
  family: string;
  signalType: string;
  typicalCodes: string;
  connectorInfo: string;
  summary: string;
  principle: string;
  specs: DatasheetSpecRow[];
  pins: DatasheetPinRow[];
  curve?: DatasheetCurveRow[];
  diagnostics: string[];
  faultThresholds?: string[];
  safetyNotes: string;
  simuplantGuide: string;
}

const SAFETY_ANALOG =
  'Utilice exclusivamente un multímetro calibrado. No perfore aislamientos ni emplee lámparas de prueba incandescentes sobre señales de 4–20 mA o 0–10 V. Para medir corriente de lazo en serie, abra únicamente la línea de señal (Pin 2) con el equipo seguro.';

const SAFETY_SWITCH_POWER =
  'Desconecte el seccionador principal de baterías antes de intervenir borneras o conectores multipin. Verifique ausencia de tensión antes de medir resistencia de bobinas o continuidad.';

function m12AnalogPins(rangeText: string): DatasheetPinRow[] {
  return [
    { pin: 'Aguja 1 (L+)', wireColor: 'Marrón', colorHex: '#7c2d12', signal: 'Alimentación +24 VDC', measurable: '+24 V respecto a 0 V de tablero' },
    { pin: 'Aguja 2 (OUT)', wireColor: 'Blanco / Señal', colorHex: '#cbd5e1', signal: 'Retorno lazo 4–20 mA', measurable: `4–20 mA en serie (${rangeText})` },
    { pin: 'Aguja 3', signal: 'No conectada', measurable: 'Libre en transmisores de 2 hilos' },
    { pin: 'Aguja 4', signal: 'No conectada', measurable: 'Libre en transmisores de 2 hilos' },
  ];
}

function prox3WirePins(activeText: string, idleText: string): DatasheetPinRow[] {
  return [
    { pin: 'Aguja 1', wireColor: 'Marrón', colorHex: '#7c2d12', signal: 'Alimentación +24 VDC', measurable: '+24 VDC continuo' },
    { pin: 'Aguja 2', signal: 'No conectada', measurable: 'Pin libre en conector M12 de 4 pines' },
    { pin: 'Aguja 3', wireColor: 'Azul', colorHex: '#2563eb', signal: 'Masa 0 VDC', measurable: '0 VDC respecto a GND' },
    { pin: 'Aguja 4', wireColor: 'Negro', colorHex: '#334155', signal: 'Salida digital PNP', measurable: `${activeText} / ${idleText}` },
  ];
}

function rockerLedRows(): DatasheetPinRow[] {
  return [
    { pin: 'Aguja 7 (+L1)', signal: 'Iluminación LED (+) 24 V', measurable: '+24 VDC al activar circuito de iluminación' },
    { pin: 'Aguja 8 (-L1)', signal: 'Iluminación LED (-) 0 V', measurable: '0 VDC masa de tablero' },
    { pin: 'Aguja 10 (+L2)', signal: 'Testigo estado salida (+) 24 V', measurable: '+24 VDC cuando la función está activa' },
    { pin: 'Aguja 9 (-L2)', signal: 'Testigo estado salida (-) 0 V', measurable: '0 VDC masa de tablero' },
  ];
}

export const INDUSTRIAL_DATASHEETS: Record<string, ComponentDatasheet> = {
  // =========================================================================
  // 1. SENSORES ANALÓGICOS 4-20 mA
  // =========================================================================
  sensor_temp_4_20ma: {
    defId: 'sensor_temp_4_20ma',
    title: 'TT-4-20mA — Transmisor de Temperatura 4–20 mA (-50 a +150 °C)',
    family: 'Sensores Analógicos de Lazo de Corriente 4–20 mA (2 hilos)',
    signalType: 'Analógica continua 4–20 mA (alimentado por lazo)',
    typicalCodes: '-2B19, -3B10, -3B11, -3B29, -4B10, -4B11, -4B29, -5B8',
    connectorInfo: 'Conector circular M12 de 4 pines (solo 2 hilos activos: Agujas 1 y 2)',
    summary:
      'Transmisor térmico electrónico a 2 hilos con elemento sensor RTD interno y acondicionador 4–20 mA para monitoreo continuo de aceite hidráulico, refrigerante y transmisión.',
    principle:
      'El transmisor toma energía del propio lazo de 24 VDC (Aguja 1) y regula la corriente que retorna por la Aguja 2 proporcionalmente a la temperatura: I(mA) = 4 + 0,08 × (T + 50). Por debajo de ~4 V entre bornes entra en bloqueo UVLO.',
    specs: [
      { label: 'Rango de medición', value: '-50 °C a +150 °C (span 200 °C)' },
      { label: 'Sensibilidad', value: '0,08 mA / °C' },
      { label: 'Tensión de lazo', value: '10 a 30 VDC (nominal 24 VDC)' },
      { label: 'Resistencia típica shunt receptor', value: '250 Ω (1,0 V a 4 mA .. 5,0 V a 20 mA)' },
      { label: 'Alarma de falla en controlador', value: '< 4 mA (> 2 s) Abierto | > 20 mA (> 2 s) Corto' },
    ],
    pins: m12AnalogPins('-50 a +150 °C'),
    curve: [
      { physical: '-50 °C', electrical: '4,00 mA', note: 'Límite inferior de escala (1,00 V en shunt 250 Ω)' },
      { physical: '0 °C', electrical: '8,00 mA', note: '25 % del rango (2,00 V en 250 Ω)' },
      { physical: '+20 °C', electrical: '9,60 mA', note: 'Temperatura ambiente de taller' },
      { physical: '+50 °C', electrical: '12,00 mA', note: 'Punto medio 50 % (3,00 V en 250 Ω)' },
      { physical: '+100 °C', electrical: '16,00 mA', note: '75 % del rango' },
      { physical: '+150 °C', electrical: '20,00 mA', note: 'Fondo de escala (5,00 V en shunt 250 Ω)' },
    ],
    diagnostics: [
      'Confirmar +24 VDC entre Aguja 1 y masa de chasis/0 V.',
      'Conectar amperímetro DC en serie únicamente con la Aguja 2 para leer mA reales sin abrir el retorno de forma permanente.',
      'Si marca 0,00 mA pese a tener 24 V en Aguja 1, verificar cable cortado o pin retrocedido en el arnés hacia el controlador.',
      'Si supera 20 mA, revisar ingreso de humedad o puente entre +24 V y la línea de señal.',
    ],
    faultThresholds: ['< 4 mA por > 2 s → Circuito ABIERTO', '> 20 mA por > 2 s → CORTOCIRCUITO'],
    safetyNotes: SAFETY_ANALOG,
    simuplantGuide:
      'Conecte Pin 1 a +24 V y Pin 2 a una entrada AI_mA del controlador o a GND mediante un resistor de 250 Ω. Ajuste la temperatura en vivo desde el panel derecho.',
  },

  sensor_press_400bar: {
    defId: 'sensor_press_400bar',
    title: 'PT-400BAR-4-20mA — Transductor de Presión Alta (0–400 bar)',
    family: 'Sensores Analógicos de Lazo de Corriente 4–20 mA (2 hilos)',
    signalType: 'Analógica continua 4–20 mA (0,04 mA/bar)',
    typicalCodes: '-2B17, -2B18 (giro/principal), -3B22..-3B25, -4B22..-4B25 (bombas), -5B6, -5B7 (engrase)',
    connectorInfo: 'Conector M12 de 4 pines (2 hilos activos: Aguja 1 = +24 V, Aguja 2 = 4–20 mA)',
    summary:
      'Transductor de alta presión hidráulica de 0 a 400 bar empleado en bombas principales, circuito de giro y líneas principales de lubricación.',
    principle:
      'Una celda extensiométrica metálica convierte la presión hidráulica en variación proporcional de corriente de lazo: I(mA) = 4 + 0,04 × P(bar). Mantiene inmunidad frente a caídas de tensión en arneses largos.',
    specs: [
      { label: 'Rango nominal', value: '0 a 400 bar' },
      { label: 'Sensibilidad', value: '0,04 mA / bar (0,80 mA cada 20 bar)' },
      { label: 'Alimentación en lazo', value: '24 VDC nominal (mín. 8 V entre bornes)' },
      { label: 'Sobrecarga admisible típica', value: '≥ 600 bar estática' },
    ],
    pins: m12AnalogPins('0–400 bar'),
    curve: [
      { physical: '0 bar', electrical: '4,00 mA', note: 'Reposo / sin presión hidráulica' },
      { physical: '40 bar', electrical: '5,60 mA', note: '10 % de escala' },
      { physical: '100 bar', electrical: '8,00 mA', note: '25 % de escala' },
      { physical: '200 bar', electrical: '12,00 mA', note: '50 % de escala' },
      { physical: '300 bar', electrical: '16,00 mA', note: '75 % de escala' },
      { physical: '400 bar', electrical: '20,00 mA', note: 'Fondo de escala máximo' },
    ],
    diagnostics: [
      'Revisar en la tabla de señales si la falla reportada es código par (ABIERTO < 4 mA) o impar (CORTO > 20 mA) en bombas principales (rango 1700–1778).',
      'Medir +24 V en Aguja 1 con respecto a masa; luego intercalar amperímetro en serie con Aguja 2.',
      'Con bomba descargada (0 bar) debe leerse ~4,00 mA estables.',
    ],
    faultThresholds: ['< 4 mA > 2 s → ABIERTO (códigos pares 1700, 1720...)', '> 20 mA > 2 s → CORTO (impares 1710, 1730...)'],
    safetyNotes: SAFETY_ANALOG,
    simuplantGuide:
      'Use el deslizador del panel derecho o los presets (0, 100, 200, 300, 400 bar) para verificar la corriente exacta en serie con un amperímetro DC o controlador SP-HYD-47.',
  },

  sensor_press_100bar: {
    defId: 'sensor_press_100bar',
    title: 'PT-100BAR-4-20mA — Transductor de Presión Servo / Carga (0–100 bar)',
    family: 'Sensores Analógicos de Lazo de Corriente 4–20 mA (2 hilos)',
    signalType: 'Analógica continua 4–20 mA (0,16 mA/bar)',
    typicalCodes: '-2B7 (servo 35 bar / SIL), -3B12, -3B13, -4B12, -4B13 (carga/control), -5B19',
    connectorInfo: 'Conector M12 de 4 pines (Aguja 1 = +24 V, Aguja 2 = 4–20 mA)',
    summary:
      'Transductor de presión media 0–100 bar utilizado en línea de servocontrol (35 bar), presión de carga de giro y válvulas de control.',
    principle:
      'Convierte la presión manométrica de 0 a 100 bar en corriente lineal de 4 a 20 mA según I(mA) = 4 + 0,16 × P(bar). En sensores supervisados por lazos de seguridad SIL (como -2B7), los umbrales de falla son más estrictos (< 3 mA y > 21 mA).',
    specs: [
      { label: 'Rango nominal', value: '0 a 100 bar' },
      { label: 'Sensibilidad', value: '0,16 mA / bar' },
      { label: 'Valor servo típico (35 bar)', value: '9,60 mA' },
      { label: 'Umbral SIL (cuando aplica)', value: '< 3 mA (abierto) / > 21 mA (corto)' },
    ],
    pins: m12AnalogPins('0–100 bar'),
    curve: [
      { physical: '0 bar', electrical: '4,00 mA', note: 'Sin presión' },
      { physical: '25 bar', electrical: '8,00 mA', note: '25 % del rango' },
      { physical: '35 bar', electrical: '9,60 mA', note: 'Presión nominal de servocontrol' },
      { physical: '50 bar', electrical: '12,00 mA', note: '50 % del rango' },
      { physical: '75 bar', electrical: '16,00 mA', note: '75 % del rango' },
      { physical: '100 bar', electrical: '20,00 mA', note: 'Fondo de escala' },
    ],
    diagnostics: [
      'A 35 bar nominales de servocontrol el multímetro en serie debe indicar exactamente 9,60 mA.',
      'Si el controlador reporta falla SIL (1636–1690) o 1780/1790, verificar humedad en el M12 y continuidad del apantallamiento.',
    ],
    faultThresholds: ['Estándar: < 4 mA / > 20 mA', 'Canal SIL (-2B7): < 3 mA / > 21 mA'],
    safetyNotes: SAFETY_ANALOG,
    simuplantGuide:
      'Conecte a una entrada 4–20 mA de SP-HYD-47 o SP-ECM-A4; pruebe con 35 bar (9,60 mA) y observe el comando resultante.',
  },

  sensor_press_10bar: {
    defId: 'sensor_press_10bar',
    title: 'PT-10BAR-4-20mA — Transductor de Baja Presión (0–10 bar)',
    family: 'Sensores Analógicos de Lazo de Corriente 4–20 mA (2 hilos)',
    signalType: 'Analógica continua 4–20 mA (1,6 mA/bar)',
    typicalCodes: 'Circuitos de baja presión / retorno / succión presurizada',
    connectorInfo: 'Conector M12 de 4 pines (Aguja 1 = +24 V, Aguja 2 = 4–20 mA)',
    summary:
      'Transductor industrial 4–20 mA calibrado para medición de presiones bajas de 0 a 10 bar con alta resolución por bar.',
    principle:
      'Sigue la relación lineal I(mA) = 4 + 1,6 × P(bar), entregando 1,6 mA adicionales por cada bar de incremento.',
    specs: [
      { label: 'Rango nominal', value: '0 a 10 bar' },
      { label: 'Sensibilidad', value: '1,60 mA / bar' },
      { label: 'Alimentación', value: '24 VDC en lazo (2 hilos)' },
    ],
    pins: m12AnalogPins('0–10 bar'),
    curve: [
      { physical: '0,0 bar', electrical: '4,00 mA' },
      { physical: '2,5 bar', electrical: '8,00 mA' },
      { physical: '5,0 bar', electrical: '12,00 mA' },
      { physical: '7,5 bar', electrical: '16,00 mA' },
      { physical: '10,0 bar', electrical: '20,00 mA' },
    ],
    diagnostics: [
      'Comprobar 24 VDC en Aguja 1 respecto a masa.',
      'Medir en serie en Aguja 2 y comparar con la curva 1,6 mA/bar.',
    ],
    faultThresholds: ['< 4 mA → Circuito abierto', '> 20 mA → Cortocircuito'],
    safetyNotes: SAFETY_ANALOG,
    simuplantGuide: 'Ideal para probar presurización de tanque o líneas de retorno en bancos 4–20 mA.',
  },

  sensor_press_2_5bar: {
    defId: 'sensor_press_2_5bar',
    title: 'PT-2.5BAR-4-20mA — Transductor de Presión Tanque / Diferencial (0–2,5 bar)',
    family: 'Sensores Analógicos de Lazo de Corriente 4–20 mA (2 hilos)',
    signalType: 'Analógica continua 4–20 mA (6,4 mA/bar)',
    typicalCodes: '-2B8, -2B9',
    connectorInfo: 'Conector M12 de 4 pines (Aguja 1 = +24 V, Aguja 2 = 4–20 mA)',
    summary:
      'Sensor de baja presión de precisión 0–2,5 bar empleado para supervisar la presurización del depósito hidráulico y succión de bombas.',
    principle:
      'Convierte 0–2,5 bar en 4–20 mA mediante I(mA) = 4 + 6,4 × P(bar). Su elevada ganancia (6,4 mA/bar) detecta pequeñas variaciones de presurización.',
    specs: [
      { label: 'Rango nominal', value: '0 a 2,5 bar' },
      { label: 'Sensibilidad', value: '6,40 mA / bar' },
      { label: 'Alimentación', value: '24 VDC en lazo (2 hilos)' },
    ],
    pins: m12AnalogPins('0–2,5 bar'),
    curve: [
      { physical: '0,00 bar', electrical: '4,00 mA' },
      { physical: '0,50 bar', electrical: '7,20 mA' },
      { physical: '1,25 bar', electrical: '12,00 mA' },
      { physical: '2,00 bar', electrical: '16,80 mA' },
      { physical: '2,50 bar', electrical: '20,00 mA' },
    ],
    diagnostics: [
      'A presión atmosférica (tanque venteado) debe medir 4,00 mA.',
      'Valores < 4 mA indican rotura de hilo o falta de 24 V en Aguja 1.',
    ],
    faultThresholds: ['< 4 mA → Circuito abierto', '> 20 mA → Cortocircuito'],
    safetyNotes: SAFETY_ANALOG,
    simuplantGuide: 'Pruebe variaciones finas en pasos de 0,05 bar desde Ajustes en Vivo.',
  },

  // =========================================================================
  // 2. SENSOR DE NIVEL DE COMBUSTIBLE 0–10 V (4 HILOS)
  // =========================================================================
  sensor_fuel_0_10v: {
    defId: 'sensor_fuel_0_10v',
    title: 'LT-FUEL-0-10V — Sensor de Nivel de Combustible (0–10 VDC, 4 hilos)',
    family: 'Sensores Analógicos de Tensión y Nivel',
    signalType: 'Tensión analógica 0–10 VDC + contacto digital fin de llenado',
    typicalCodes: '-3B9 (lado izquierdo LH), -4B9 (lado derecho RH)',
    connectorInfo: 'Conector de 4 pines activos (1: +24 V, 2: 0 V, 3: 0–10 V, 4: Contacto lleno)',
    summary:
      'Sonda tubular capacitiva/electrónica de nivel de combustible alimentada a 24 VDC que entrega señal proporcional de 1 a 10 VDC en banda viva (reservando 0 V para diagnóstico de rotura) y una cuarta línea discreta de depósito lleno.',
    principle:
      'Con alimentación válida (+24 V en Aguja 1, 0 V en Aguja 2), la Aguja 3 entrega V = 1,0 + 0,09 × Nivel(%). Si falta alimentación o se corta el cable cae a 0,0 V. Al alcanzar el límite de llenado (≥ 95 %), la Aguja 4 conmuta a 0 V para corte de surtidor.',
    specs: [
      { label: 'Alimentación', value: '+24 VDC (Aguja 1) / 0 VDC (Aguja 2)' },
      { label: 'Señal útil (depósito vacío → lleno)', value: '+1,0 VDC a +10,0 VDC' },
      { label: 'Indicación de rotura / falla', value: '0,0 VDC (< 1 V por > 2 s)' },
      { label: 'Contacto fin de llenado (Aguja 4)', value: '0 VDC cuando depósito lleno' },
    ],
    pins: [
      { pin: 'Aguja 1', signal: 'Alimentación +24 VDC', measurable: '+24 VDC continuo' },
      { pin: 'Aguja 2', signal: 'Masa 0 VDC', measurable: '0 VDC referencia de señal' },
      { pin: 'Aguja 3', signal: 'Señal analógica 0–10 V', measurable: '+1 V vacío / +10 V lleno / 0 V rotura' },
      { pin: 'Aguja 4', signal: 'Contacto depósito lleno', measurable: '0 VDC cuando está lleno / abierto en nivel normal' },
    ],
    curve: [
      { physical: 'Falla / cable roto', electrical: '0,00 V', note: 'Dispara código 2670 / 3670 ABIERTO (< 1 V)' },
      { physical: '0 % (Vacío)', electrical: '1,00 V', note: 'Depósito vacío operativo' },
      { physical: '25 %', electrical: '3,25 V' },
      { physical: '50 %', electrical: '5,50 V' },
      { physical: '75 %', electrical: '7,75 V' },
      { physical: '100 % (Lleno)', electrical: '10,00 V', note: 'Aguja 4 conmuta a 0 V; > 10 V dispara 2680 / 3680 CORTO' },
    ],
    diagnostics: [
      'Verificar +24 V en Aguja 1 y continuidad a masa en Aguja 2.',
      'Medir tensión DC entre Aguja 3 y Aguja 2: debe encontrarse estrictamente entre +1,0 V y +10,0 V.',
      'Nota técnica documental: en los códigos 2680/3680 (CORTO), el umbral real se dispara por encima de +10 V CC (por ejemplo, cruce con línea de +24 V).',
    ],
    faultThresholds: ['< 1,0 V (> 2 s) → Código 2670/3670 ABIERTO', '> 10,0 V (> 2 s) → Código 2680/3680 CORTO'],
    safetyNotes: SAFETY_ANALOG,
    simuplantGuide:
      'Conecte Pin 1 a +24 V, Pin 2 a GND y mida Pin 3 con un Voltímetro DC. También puede conectar Pin 4 a una lámpara testigo desde +24 V para ver el aviso de tanque lleno.',
  },

  // =========================================================================
  // 3. SENSORES INDUCTIVOS DE PROXIMIDAD PNP (3 HILOS)
  // =========================================================================
  sensor_prox_15mm: {
    defId: 'sensor_prox_15mm',
    title: 'PROX-IND-15MM-PNP — Interruptor de Proximidad Inductivo (15 mm)',
    family: 'Sensores Inductivos de Proximidad 24 VDC (3 hilos)',
    signalType: 'Digital PNP 3 hilos (+24 V activo / 0 V reposo)',
    typicalCodes: '-2B2, -3B18, -3B19, -4B18 (escalera de acceso / compuerta servicio)',
    connectorInfo: 'M12 de 4 pines con 3 hilos activos (Agujas 1, 3 y 4; Aguja 2 sin uso)',
    summary:
      'Sensor inductivo sin contacto de 15 mm de distancia de conmutación para detección de posición segura de escalera hidráulica y compuertas de servicio.',
    principle:
      'Un oscilador electromagnético frontal detecta metales ferrosos dentro de 15 mm y conmuta la etapa de salida PNP conectando la Aguja 4 a +24 VDC.',
    specs: [
      { label: 'Alimentación', value: '24 VDC (10–30 VDC)' },
      { label: 'Distancia nominal de sensado', value: '15 mm' },
      { label: 'Tipo de salida', value: 'PNP NA (conmuta +24 V al detectar)' },
    ],
    pins: prox3WirePins('+24 VDC activado', '0 VDC reposo'),
    diagnostics: [
      'Confirmar +24 V en Aguja 1 (Marrón) y 0 V en Aguja 3 (Azul).',
      'Acercar una pieza metálica a la cara sensora (< 15 mm) y comprobar que Aguja 4 (Negro) conmuta de 0 V a +24 V.',
    ],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide:
      'Haga clic sobre el símbolo durante la simulación (o use el botón del panel derecho) para simular la detección de metal y observar el cambio +24 V / 0 V en Pin 4.',
  },

  sensor_prox_30mm: {
    defId: 'sensor_prox_30mm',
    title: 'PROX-IND-30MM-PNP — Iniciador Inductivo de Corte (30 mm)',
    family: 'Sensores Inductivos de Proximidad 24 VDC (3 hilos)',
    signalType: 'Digital PNP 3 hilos (+24 V activo / 0 V reposo)',
    typicalCodes: '-2B11, -2B12, -2B13 (amortiguación / corte de cucharón y brazo)',
    connectorInfo: 'M12 de 4 pines sobre cuerpo roscado M18x1 con LED indicador 4 vías',
    summary:
      'Sensor inductivo robusto de largo alcance (30 mm) utilizado para corte de fin de carrera en cinemática de cucharón y brazo.',
    principle:
      'Al aproximarse la leva metálica de fin de carrera a ≤ 30 mm, la salida PNP entrega +24 VDC hacia el controlador de servocontrol (-2A1) para desacelerar el movimiento.',
    specs: [
      { label: 'Alimentación', value: '24 VDC' },
      { label: 'Distancia de conmutación', value: '30 mm (cuerpo M18x1)' },
      { label: 'Indicador integrado', value: 'LED visible 360° (4 vías)' },
    ],
    pins: prox3WirePins('+24 VDC activado', '0 VDC reposo'),
    diagnostics: [
      'Verificar que el LED integrado encienda al enfrentar metal.',
      'Medir tensión en Aguja 4 respecto a Aguja 3 (0 V): debe pasar de 0 V a +24 V al activarse.',
    ],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide:
      'Ideal para probar enclavamientos de fin de carrera junto a una entrada digital DI del controlador o una electroválvula de corte.',
  },

  sensor_prox_lube: {
    defId: 'sensor_prox_lube',
    title: 'PROX-LUBE-PNP — Iniciador de Ciclo de Engrase (con LED)',
    family: 'Sensores Inductivos de Proximidad 24 VDC (3 hilos)',
    signalType: 'Digital PNP 3 hilos (+24 V pulso de ciclo)',
    typicalCodes: '-5B2 (Línea A, código 4050), -5B3 (Línea B, código 4070)',
    connectorInfo: 'Cable naranja 3 hilos en arnés estilo Y (BR +24V, BL 0V, SW señal)',
    summary:
      'Sensor inductivo montado en el dosificador del sistema centralizado de lubricación para confirmar que el pistón dosificador completó su carrera en < 2 minutos.',
    principle:
      'Cada ciclo de bombeo desplaza un vástago metálico frente al iniciador, enviando un pulso de +24 VDC hacia el controlador auxiliar (-5A1) y encendiendo el LED naranja en el cuerpo del sensor.',
    specs: [
      { label: 'Alimentación', value: '24 VDC (Marrón +24 V / Azul 0 V)' },
      { label: 'Salida', value: 'Negro = +24 VDC durante detección de vástago' },
      { label: 'Tiempo máximo sin pulso', value: '2 min tras inicio de ciclo (códigos 4050/4070)' },
    ],
    pins: prox3WirePins('+24 VDC (LED naranja ON)', '0 VDC reposo'),
    diagnostics: [
      'Comprobar LED naranja en el propio sensor y compararlo con el LED de gabinete (-X1/384).',
      'Si el LED del sensor enciende al acercar metal, la falla está en el arnés naranja estilo Y o conectores intermedios (-X108.2 / -X105).',
    ],
    faultThresholds: ['4050 / 4070: Sin pulso +24 V durante 2 minutos tras arranque de lubricación'],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide:
      'Conecte Pin 4 a una entrada DI del controlador o a una lámpara testigo 24 V y alterne el sensor para simular pulsos de engrase.',
  },

  // =========================================================================
  // 4. SENSORES DE NIVEL (3 HILOS)
  // =========================================================================
  sensor_level_oil_npn: {
    defId: 'sensor_level_oil_npn',
    title: 'LS-CAP-OIL-NPN — Sensor de Nivel Bedia Aceite / Caja PTO',
    family: 'Sensores de Nivel de Fluidos (3 hilos, 24 VDC)',
    signalType: 'Digital NPN colector abierto a masa (Fail-Safe: 0 V = OK, Abierto = Bajo)',
    typicalCodes: '-2B10 (tanque hidr.), -3B17/-3B33/-4B17/-4B33 (caja PTO), -5B1/-5B17/-5B18',
    connectorInfo: 'Cuerpo roscado de latón con 3 terminales (+, -, S)',
    summary:
      'Interruptor de nivel electrónico tipo flotador/capacitivo con lógica de seguridad positiva: mantiene la salida S cerrada a 0 V mientras existe aceite suficiente y abre el circuito ante nivel bajo o corte de cable.',
    principle:
      'Alimentado entre + (+24 V) y - (0 V), su electrónica interna cierra el terminal S a 0 V cuando el sensor está sumergido en aceite. Si el nivel cae o se corta el suministro, S queda en alta impedancia (abierto).',
    specs: [
      { label: 'Alimentación', value: '+24 VDC (Pin +) / 0 VDC (Pin -)' },
      { label: 'Salida S con nivel correcto', value: '0 VDC (conmutado a masa)' },
      { label: 'Salida S con nivel bajo', value: 'Circuito abierto (alta impedancia)' },
    ],
    pins: [
      { pin: 'Pin +', signal: 'Alimentación +24 VDC', measurable: '+24 VDC' },
      { pin: 'Pin -', signal: 'Referencia 0 VDC', measurable: '0 VDC' },
      { pin: 'Pin S', signal: 'Salida NPN segura contra falla', measurable: '0 V (nivel OK) / Abierto (nivel bajo)' },
    ],
    diagnostics: [
      'Con alimentación correcta (+24 V entre + y -) y nivel lleno, S debe leer ~0 V con carga pull-up.',
      'Si el conector se desconecta o falla alimentación, el circuito queda abierto (el controlador interpreta nivel bajo de inmediato por seguridad).',
    ],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide:
      'Coloque una resistencia pull-up o bobina de relé entre +24 V y el pin S: al pasar a NIVEL BAJO el relé se desenergizará automáticamente.',
  },

  sensor_level_water_npn: {
    defId: 'sensor_level_water_npn',
    title: 'LS-CAP-WATER-NPN — Sensor de Nivel Bedia Agua / Refrigerante',
    family: 'Sensores de Nivel de Fluidos (3 hilos, 24 VDC)',
    signalType: 'Digital NPN a masa (0 V = Nivel OK, Abierto = Nivel bajo)',
    typicalCodes: '-3B1, -4B1 (nivel líquido refrigerante)',
    connectorInfo: 'Cuerpo de latón 3 pines (+, -, S)',
    summary:
      'Interruptor capacitivo/flotador específico para circuitos de agua y refrigerante del motor, con lógica segura contra rotura de cable.',
    principle:
      'Idéntica arquitectura a la familia LS-CAP-OIL-NPN calibrada para constante dieléctrica de refrigerante/agua: pin S conectado a 0 V cuando hay fluido, circuito abierto ante bajo nivel.',
    specs: [
      { label: 'Alimentación', value: '+24 VDC (+ / -)' },
      { label: 'Lógica de salida S', value: '0 V nivel OK / Circuito abierto nivel bajo' },
    ],
    pins: [
      { pin: 'Pin +', signal: '+24 VDC', measurable: '+24 VDC' },
      { pin: 'Pin -', signal: '0 VDC', measurable: '0 VDC' },
      { pin: 'Pin S', signal: 'Salida conmutada a masa', measurable: '0 V (OK) / Abierto (bajo)' },
    ],
    diagnostics: [
      'Verificar alimentación de +24 V en pin + y masa firme en pin -.',
      'No confundir la lectura de abierto: siempre probar en vacío vs. sumergido.',
    ],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Conecte S al negativo de un piloto LED desde +24 V para simular testigo de nivel OK.',
  },

  sensor_level_swing_pnp: {
    defId: 'sensor_level_swing_pnp',
    title: 'LS-SWING-PNP — Sensor de Nivel de Engranaje de Giro',
    family: 'Sensores de Nivel de Fluidos (3 hilos, 24 VDC)',
    signalType: 'Digital PNP (+24 V = Nivel OK, Abierto = Nivel bajo)',
    typicalCodes: '-2B15, -2B16, -2B28, -2B29 (cajas reductoras de giro)',
    connectorInfo: 'Conector M12 de 4 pines (Aguja 1 = +24 V, Aguja 3 = 0 V, Aguja 4 = Señal)',
    summary:
      'Sensor electrónico de nivel de aceite para reductores del mecanismo de rotación/giro, con salida PNP normalmente cerrada en servicio.',
    principle:
      'Con nivel correcto de lubricante en el reductor, la Aguja 4 entrega +24 VDC hacia el controlador; ante descenso del nivel abre el circuito.',
    specs: [
      { label: 'Alimentación', value: 'Aguja 1 = +24 VDC | Aguja 3 = 0 VDC' },
      { label: 'Salida (Aguja 4)', value: '+24 VDC nivel OK / Circuito abierto nivel bajo' },
    ],
    pins: prox3WirePins('+24 VDC (Nivel OK)', 'Circuito abierto (Nivel bajo)'),
    diagnostics: [
      'A diferencia de los sensores Bedia (salida 0 V en S), este modelo entrega +24 V en Aguja 4 cuando el nivel es correcto.',
    ],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Conecte Aguja 4 hacia una entrada digital 24 V o bobina de relé a 0 V.',
  },

  sensor_level_grease_empty: {
    defId: 'sensor_level_grease_empty',
    title: 'LS-GREASE-EMPTY — Sensor de Nivel Vacío Depósito de Engrase',
    family: 'Sensores de Nivel de Fluidos (3 hilos, 24 VDC)',
    signalType: 'Digital PNP NC (+24 V cuando vacío / 0 V cuando hay grasa)',
    typicalCodes: '-5B13, -5B14',
    connectorInfo: 'Cable 3 hilos (Marrón +24 V, Azul 0 V, Negro/Blanco señal)',
    summary:
      'Detector de nivel mínimo en el contenedor de lubricante del sistema centralizado de engrase.',
    principle:
      'Cuando el tambor se vacía por debajo del umbral inferior, el contacto conmuta +24 VDC en la línea de salida para disparar alerta de recarga.',
    specs: [
      { label: 'Alimentación', value: 'Marrón +24 VDC / Azul 0 VDC' },
      { label: 'Salida (Negro/Blanco)', value: '+24 VDC depósito vacío / 0 VDC no vacío' },
    ],
    pins: prox3WirePins('+24 VDC (Depósito vacío)', '0 VDC (Con grasa)'),
    diagnostics: ['Comprobar alimentación Marrón/Azul antes de diagnosticar falso aviso de depósito vacío.'],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Alterne el estado en Ajustes en Vivo para probar la alarma de depósito vacío.',
  },

  sensor_level_grease_full: {
    defId: 'sensor_level_grease_full',
    title: 'LS-GREASE-FULL — Sensor de Nivel Lleno Depósito de Engrase',
    family: 'Sensores de Nivel de Fluidos (3 hilos, 24 VDC)',
    signalType: 'Digital PNP NA (+24 V cuando alcanza nivel lleno)',
    typicalCodes: '-5B15, -5B16',
    connectorInfo: 'Cable 3 hilos (Marrón +24 V, Azul 0 V, Negro señal)',
    summary:
      'Detector de nivel máximo del depósito de engrase para corte automático durante el rellenado.',
    principle:
      'Contacto normalmente abierto en estado vacío/parcial que conmuta +24 VDC en la línea negra al alcanzarse el nivel de llenado máximo. (Nota técnica: corrige la errata textual de la ficha original 9.5.2.44 coherente con su símbolo eléctrico NA).',
    specs: [
      { label: 'Alimentación', value: 'Marrón +24 VDC / Azul 0 VDC' },
      { label: 'Salida (Negro)', value: '+24 VDC depósito lleno / 0 VDC no lleno' },
    ],
    pins: prox3WirePins('+24 VDC (Depósito lleno)', '0 VDC (No lleno)'),
    diagnostics: ['Verificar estado del contacto al llegar al tope de llenado y cableado hasta el módulo auxiliar.'],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Úselo en conjunto con LS-GREASE-EMPTY para simular ciclo de llenado y vaciado del tambor.',
  },

  // =========================================================================
  // 5. PRESOSTATOS, TERMOSTATOS Y CONTAMINACIÓN (2 HILOS)
  // =========================================================================
  sw_filter_contam: {
    defId: 'sw_filter_contam',
    title: 'SW-FILTER-CONTAM — Interruptor de Contaminación de Filtro',
    family: 'Interruptores Binarios de Proceso (2 hilos)',
    signalType: 'Contacto seco NA a masa (0 V cuando colmatado / abierto cuando limpio)',
    typicalCodes: '-3B2..-3B8, -4B2..-4B8, -5B9..-5B12',
    connectorInfo: 'Conector 2 pines en cabeza portafiltro hidráulico',
    summary:
      'Interruptor diferencial de presión en filtros de alta y retorno que cierra circuito cuando el elemento filtrante alcanza colmatación.',
    principle:
      'Pin 1 recibe referencia de 0 V. Cuando el filtro está limpio el contacto permanece abierto; al superarse la presión diferencial por suciedad, cierra Pin 2 a 0 V.',
    specs: [
      { label: 'Estado limpio', value: 'Circuito abierto entre Aguja 1 y Aguja 2' },
      { label: 'Estado contaminado', value: 'Continuidad / 0 VDC entre Aguja 1 y Aguja 2' },
    ],
    pins: [
      { pin: 'Aguja 1', signal: 'Referencia 0 V', measurable: '0 VDC permanente' },
      { pin: 'Aguja 2', signal: 'Retorno alarma filtro', measurable: '0 V si contaminado / Abierto si limpio' },
    ],
    diagnostics: [
      'Medir continuidad en frío (sin caudal) o revisar con óhmetro desconectado: debe abrirse completamente si el filtro está limpio.',
    ],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Clic directo sobre el símbolo para alternar entre Filtro Limpio y Contaminado.',
  },

  tsw_92_87c: {
    defId: 'tsw_92_87c',
    title: 'TSW-92-87C — Interruptor Térmico / Termostato (92 °C / 87 °C)',
    family: 'Interruptores Binarios de Proceso (2 hilos)',
    signalType: 'Contacto térmico NA con histéresis (cierra ≥ 92 °C, abre ≤ 87 °C)',
    typicalCodes: '-2B20..-2B27, -3B14, -3B15, -4B14, -4B15',
    connectorInfo: 'Sensor térmico roscado de 2 pines',
    summary:
      'Termostato bimetálico de protección térmica para bombas principales y reductor de giro.',
    principle:
      'Permanece abierto en operación normal (< 87 °C). Cuando la temperatura alcanza o supera 92 °C cierra sus terminales (0 V); al enfriar, mantiene el cierre hasta descender a ≤ 87 °C (5 °C de histéresis para evitar rebote).',
    specs: [
      { label: 'Temperatura de cierre (alarma)', value: '≥ 92 °C' },
      { label: 'Temperatura de apertura (reposición)', value: '≤ 87 °C' },
      { label: 'Histéresis térmica', value: '5 °C' },
    ],
    pins: [
      { pin: 'Aguja 1', signal: 'Común 0 VDC', measurable: '0 VDC' },
      { pin: 'Aguja 2', signal: 'Contacto térmico NA', measurable: '0 V si T ≥ 92 °C / Abierto si T ≤ 87 °C' },
    ],
    diagnostics: [
      'A temperatura ambiente debe haber circuito abierto entre Pin 1 y Pin 2. Si marca continuidad en frío está pegado/en corto.',
    ],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide:
      'Suba la temperatura con el slider por encima de 92 °C para observar el cierre y bájela bajo 87 °C para comprobar la histéresis.',
  },

  psw_20bar_no: {
    defId: 'psw_20bar_no',
    title: 'PSW-20BAR-NO — Presostato 20 bar NA',
    family: 'Interruptores Binarios de Proceso (2 hilos)',
    signalType: 'Contacto seco NA (cierra ≥ 20 bar, abre < 18 bar)',
    typicalCodes: '-2B1 (servopresión ascensor de depósito)',
    connectorInfo: 'Presostato hidráulico de 2 pines',
    summary:
      'Interruptor de presión normalmente abierto calibrado a 20 bar de servopresión.',
    principle:
      'Con Pin 1 alimentado a +24 VDC, al alcanzar 20 bar de servopresión hidráulica cierra hacia Pin 2 entregando +24 VDC.',
    specs: [
      { label: 'Presión de cierre', value: '≥ 20 bar' },
      { label: 'Presión de apertura', value: '≤ 18 bar' },
      { label: 'Tensión nominal', value: '24 VDC' },
    ],
    pins: [
      { pin: 'Aguja 1', signal: 'Alimentación +24 VDC', measurable: '+24 VDC' },
      { pin: 'Aguja 2', signal: 'Salida conmutada NA', measurable: '+24 V si P ≥ 20 bar / Abierto si P < 20 bar' },
    ],
    diagnostics: ['Comprobar llegada de +24 V a Aguja 1 antes de verificar conmutación de Aguja 2 a 20 bar.'],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Mueva el deslizador de presión de 0 a 40 bar y observe el cierre exacto en 20 bar.',
  },

  psw_0_5bar_nc: {
    defId: 'psw_0_5bar_nc',
    title: 'PSW-0.5BAR-NC — Presostato 0,5 bar NC (Retorno PTO)',
    family: 'Interruptores Binarios de Proceso (2 hilos)',
    signalType: 'Contacto seco NC (cerrado < 0,5 bar / abierto ≥ 0,5 bar)',
    typicalCodes: '-3B16, -4B16 (presión de aceite caja de engranajes PTO)',
    connectorInfo: 'Conector Deutsch DT04-2P (2 pines, contacto NC)',
    summary:
      'Presostato normalmente cerrado (NC) que confirma presión de aceite en caja PTO con motores en marcha.',
    principle:
      'Con los motores apagados (presión < 0,5 bar) existe continuidad entre Aguja 1 y Aguja 2. Cuando los motores arrancan y la presión supera 0,5 bar, el contacto abre.',
    specs: [
      { label: 'Motores parados (< 0,5 bar)', value: 'Continuidad (contacto NC cerrado)' },
      { label: 'Motores en marcha (≥ 0,5 bar)', value: 'Circuito abierto' },
    ],
    pins: [
      { pin: 'Aguja 1', signal: 'Terminal 1 contacto NC', measurable: 'Continuidad con Pin 2 a < 0,5 bar' },
      { pin: 'Aguja 2', signal: 'Terminal 2 contacto NC', measurable: 'Abierto respecto a Pin 1 a ≥ 0,5 bar' },
    ],
    diagnostics: [
      'A diferencia de un presostato NA, en reposo DEBE medir continuidad (~0 Ω). Si marca abierto con motor detenido está dañado.',
    ],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'En reposo (0 bar) inicia cerrado; al subir sobre 0,5 bar en Ajustes en Vivo el contacto se abre.',
  },

  psw_air_508mm: {
    defId: 'psw_air_508mm',
    title: 'PSW-AIR-508MM — Interruptor de Restricción Filtro de Aire (508 mm H₂O)',
    family: 'Interruptores Binarios de Proceso (2 hilos)',
    signalType: 'Presostato de vacío NA (cierra ≥ 508 mm H₂O / 20" H₂O)',
    typicalCodes: '-3B20, -3B21, -3B31, -3B32, -4B20, -4B21, -4B31, -4B32',
    connectorInfo: 'Interruptor de depresión 2 pines en admisión de aire',
    summary:
      'Interruptor diferencial de vacío para monitoreo de obstrucción de filtros de aire de admisión diésel.',
    principle:
      'Cierra señal de +24 VDC desde Aguja 1 hacia Aguja 2 cuando la restricción en admisión supera 508 mm columna de agua (20" H₂O).',
    specs: [
      { label: 'Umbral de cierre', value: '≥ 508 mm H₂O (20" H₂O)' },
      { label: 'Umbral de reposición', value: '≤ 480 mm H₂O' },
    ],
    pins: [
      { pin: 'Aguja 1', signal: '+24 VDC', measurable: '+24 VDC' },
      { pin: 'Aguja 2', signal: 'Salida restricción NA', measurable: '+24 V cerrado si restricción ≥ 508 mm H₂O' },
    ],
    diagnostics: ['Probar cierre con bomba manual de vacío hasta 20" H₂O o verificar ausencia de falsos cierres en arnés.'],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Ajuste la depresión desde 0 hasta 800 mmH₂O en el panel derecho.',
  },

  // =========================================================================
  // 6. INTERRUPTORES DE CABINA Y OPERADOR
  // =========================================================================
  rocker_1p_mom: {
    defId: 'rocker_1p_mom',
    title: 'ROCKER-1P-MOM-LED — Interruptor Basculante 1 Lado Muelle + Doble LED',
    family: 'Interruptores de Cabina y Operador (24 VDC)',
    signalType: 'Basculante momentáneo SPST (2–3) + LED iluminación (7–8) + LED testigo (10–9)',
    typicalCodes: '-2S5, -2S7, -3S1..-3S3, -4S1..-4S3, -5S2, -5S7, -5S8',
    connectorInfo: 'Base modular de consola de cabina (pines funcionales 2, 3, 7, 8, 9, 10)',
    summary:
      'Interruptor basculante de retorno por muelle para pulsos de mando en cabina, equipado con LED de retroiluminación nocturna y LED indicador de retorno de controlador.',
    principle:
      'Al activar la tecla cierra continuidad momentánea entre Aguja 2 y Aguja 3. Los pares 7–8 (iluminación tablero) y 10–9 (testigo de salida activa del controlador) operan de manera independiente a 24 VDC.',
    specs: [
      { label: 'Contacto principal', value: '2–3 cerrado al activar (retorno por muelle)' },
      { label: 'LED Iluminación', value: 'Pin 7 (+) a Pin 8 (-) · 24 VDC' },
      { label: 'LED Estado / Salida', value: 'Pin 10 (+) a Pin 9 (-) · 24 VDC' },
    ],
    pins: [
      { pin: 'Agujas 2 y 3', signal: 'Contacto principal', measurable: 'Continuidad al activar' },
      ...rockerLedRows(),
    ],
    diagnostics: ['Comprobar continuidad entre 2 y 3 al presionar, y polaridad +24 V en 7 y 10 respecto a masa en 8 y 9.'],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Conmute ON/OFF haciendo clic en el interruptor o desde Ajustes en Vivo; conecte 7-8 y 10-9 a 24 V/GND para ver brillar ambos LEDs.',
  },

  rocker_2w_mom: {
    defId: 'rocker_2w_mom',
    title: 'ROCKER-2W-MOM-LED — Interruptor Basculante 2 Lados Muelle + Doble LED',
    family: 'Interruptores de Cabina y Operador (24 VDC)',
    signalType: 'Selector de 3 posiciones MOM-OFF-MOM (1–2 / 2–3) + 2 LEDs 24 V',
    typicalCodes: '-3S5, -4S5, -5S1',
    connectorInfo: 'Base modular de consola de cabina (1, 2, 3, 7, 8, 9, 10)',
    summary:
      'Interruptor basculante bidireccional con centro en reposo y retorno por muelle hacia izquierda o derecha.',
    principle:
      'El común (Aguja 2) conmuta hacia Aguja 1 al pulsar un lado o hacia Aguja 3 al pulsar el lado opuesto.',
    specs: [
      { label: 'Posición izquierda (-1)', value: 'Continuidad entre Aguja 1 y Aguja 2' },
      { label: 'Posición centro (0)', value: 'Ambos contactos abiertos' },
      { label: 'Posición derecha (+1)', value: 'Continuidad entre Aguja 2 y Aguja 3' },
    ],
    pins: [
      { pin: 'Agujas 1, 2, 3', signal: 'Conmutación bidireccional', measurable: '1–2 o 2–3 según sentido' },
      ...rockerLedRows(),
    ],
    diagnostics: ['Verificar en posición central que no exista continuidad cruzada entre 1, 2 y 3.'],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Use los botones IZQ / CENTRO / DER en Ajustes en Vivo o haga clic sobre el símbolo para ciclar.',
  },

  rocker_1p_onoff: {
    defId: 'rocker_1p_onoff',
    title: 'ROCKER-1P-ONOFF-LED — Interruptor Basculante 1 Polo Fijo (ON-OFF)',
    family: 'Interruptores de Cabina y Operador (24 VDC)',
    signalType: 'Interruptor mantenido 1 polo (2–3) + 2 LEDs 24 V',
    typicalCodes: '-1S16, -2S1..-2S4, -3S4, -3S6, -4S6',
    connectorInfo: 'Base modular de consola (pines 2, 3, 7, 8, 9, 10)',
    summary: 'Interruptor basculante enclavado de dos posiciones fijas (ON / OFF) para habilitación de sistemas.',
    principle: 'Mantiene cerrado el circuito entre Agujas 2 y 3 mientras permanece en posición activada.',
    specs: [
      { label: 'Contacto', value: 'Mantenido entre 2 y 3' },
      { label: 'LEDs', value: '7–8 iluminación y 10–9 testigo de salida 24 VDC' },
    ],
    pins: [
      { pin: 'Agujas 2 y 3', signal: 'Contacto mantenido ON/OFF', measurable: 'Continuidad al activar' },
      ...rockerLedRows(),
    ],
    diagnostics: ['Medir caída de tensión sobre 2–3 en posición ON (debe ser ~0 V).'],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Clic directo para enclavar o desenclavar el circuito.',
  },

  rocker_2p_onoff: {
    defId: 'rocker_2p_onoff',
    title: 'ROCKER-2P-ONOFF-LED — Interruptor Basculante 2 Polos Fijos (DPST)',
    family: 'Interruptores de Cabina y Operador (24 VDC)',
    signalType: 'Doble polo simultáneo (2–3 y 5–6) + 2 LEDs 24 V',
    typicalCodes: '-1S10, -1S11, -1S12, -1S13, -1S14 (luces de trabajo / auxiliares)',
    connectorInfo: 'Base modular de consola (2, 3, 5, 6, 7, 8, 9, 10)',
    summary:
      'Interruptor basculante de doble circuito aislado accionado por una sola tecla, ideal para comandar iluminación izquierda/derecha simultáneamente.',
    principle: 'Al pasar a ON cierra simultáneamente el polo 1 (2–3) y el polo 2 (5–6).',
    specs: [
      { label: 'Polo 1', value: 'Aguja 2 ↔ Aguja 3' },
      { label: 'Polo 2', value: 'Aguja 5 ↔ Aguja 6' },
      { label: 'Aislamiento entre polos', value: 'Circuitos galvánicamente independientes' },
    ],
    pins: [
      { pin: 'Agujas 2 y 3', signal: 'Contacto Polo 1', measurable: 'Continuidad simultánea en ON' },
      { pin: 'Agujas 5 y 6', signal: 'Contacto Polo 2', measurable: 'Continuidad simultánea en ON' },
      ...rockerLedRows(),
    ],
    diagnostics: ['Comprobar que ambos polos conmuten al mismo tiempo para evitar asimetría en faros o relés.'],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Permite encender dos cargas independientes de 24 V con una sola acción.',
  },

  rocker_wiper_dpdt: {
    defId: 'rocker_wiper_dpdt',
    title: 'ROCKER-WIPER-DPDT — Selector Limpiaparabrisas 2 Polos / 2 Lados',
    family: 'Interruptores de Cabina y Operador (24 VDC)',
    signalType: 'Doble polo bidireccional (1–2/4–5 y 2–3/5–6) + 2 LEDs',
    typicalCodes: '-1S15',
    connectorInfo: 'Base modular de consola completa de 10 pines',
    summary:
      'Interruptor selector multiposición para control de motor limpiaparabrisas y lavaparabrisas.',
    principle:
      'Al activar al lado derecho cierra simultáneamente 1–2 y 4–5; al activar al lado izquierdo cierra 2–3 y 5–6; el centro deja los contactos en reposo.',
    specs: [
      { label: 'Lado derecho (+1)', value: '1–2 cerrados y 4–5 cerrados' },
      { label: 'Lado izquierdo (-1)', value: '2–3 cerrados y 5–6 cerrados' },
      { label: 'LEDs', value: '7–8 iluminación y 10–9 testigo' },
    ],
    pins: [
      { pin: 'Agujas 1, 2, 3', signal: 'Polo A (común en 2)', measurable: '1–2 (der.) / 2–3 (izq.)' },
      { pin: 'Agujas 4, 5, 6', signal: 'Polo B (común en 5)', measurable: '4–5 (der.) / 5–6 (izq.)' },
      ...rockerLedRows(),
    ],
    diagnostics: ['Verificar los dos pares de continuidad para cada posición izquierda/derecha.'],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Use IZQ / CENTRO / DER para comprobar la inversión o selección doble.',
  },

  sw_seat_24v: {
    defId: 'sw_seat_24v',
    title: 'SW-SEAT-24V — Interruptor de Contacto del Asiento del Operador',
    family: 'Interruptores de Cabina y Operador (24 VDC)',
    signalType: 'Contacto NA de seguridad (2 hilos, +24 V cuando ocupado)',
    typicalCodes: '-2S6',
    connectorInfo: 'Conector 2 pines bajo el asiento del operador',
    summary:
      'Microinterruptor de seguridad hombre-presente que habilita el bloque servo (-2Y18) solo cuando el operador está sentado.',
    principle:
      'Aguja 1 recibe +24 VDC; cuando el operador ocupa el asiento, el contacto cierra y entrega +24 VDC en Aguja 2.',
    specs: [
      { label: 'Sin operador', value: 'Circuito abierto en Aguja 2' },
      { label: 'Operador sentado', value: '+24 VDC en Aguja 2' },
    ],
    pins: [
      { pin: 'Aguja 1', signal: '+24 VDC alimentación', measurable: '+24 VDC' },
      { pin: 'Aguja 2', signal: 'Habilitación servo', measurable: '+24 VDC con operador / Abierto vacío' },
    ],
    diagnostics: ['Si los mandos hidráulicos quedan bloqueados, verificar +24 V en Aguja 1 y cierre hacia Aguja 2 al presionar el cojín.'],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Conéctelo en serie con VALVE-ONOFF-19R (-2Y18) para reproducir el enclavamiento real de seguridad del asiento.',
  },

  // =========================================================================
  // 7. ACTUADORES HIDRÁULICOS (VÁLVULAS 24 VDC)
  // =========================================================================
  valve_prop_24v: {
    defId: 'valve_prop_24v',
    title: 'PROP-VALVE-24V — Válvula Hidráulica Proporcional Genérica (14 Ω)',
    family: 'Actuadores y Electroválvulas Hidráulicas',
    signalType: 'Actuador inductivo PWM con dither (200–800 mA)',
    typicalCodes: 'Genérico para controladores SP-HYD-47 / SP-EPC-24',
    connectorInfo: 'Conector 2 pines DIN 43650 / Deutsch',
    summary: 'Solenoide proporcional de arquitectura abierta de 14 Ω / 35 mH para control continuo de caudal o presión.',
    principle: 'La apertura del carrete sigue la corriente media filtrada entre 200 mA (0 %) y 800 mA (100 %).',
    specs: [
      { label: 'Resistencia de bobina', value: '14 Ω' },
      { label: 'Inductancia', value: '35 mH' },
      { label: 'Banda de apertura', value: '200 mA (0 %) a 800 mA (100 %)' },
    ],
    pins: [
      { pin: 'Pin 1 (+)', signal: 'Entrada PWM / corriente controlada', measurable: 'Corriente 200–800 mA' },
      { pin: 'Pin 2 (-)', signal: 'Retorno 0 V / masa', measurable: '0 V' },
    ],
    diagnostics: ['Medir resistencia de bobina con equipo apagado (~14 Ω).'],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Conéctela a la salida PWM_P de cualquier controlador industrial.',
  },

  valve_prop_servo_23r: {
    defId: 'valve_prop_servo_23r',
    title: 'VALVE-PROP-SERVO-23R — Válvula Proporcional Bloque Servo (23 Ω, 0–650 mA)',
    family: 'Actuadores y Electroválvulas Hidráulicas',
    signalType: 'Solenoide proporcional 23 Ω · 0–650 mA',
    typicalCodes: '-2Y1 a -2Y16 (válvulas proporcionales del bloque servocontrol)',
    connectorInfo: 'Conector 2 pines DIN con indicador LED integrado en bloque',
    summary:
      'Válvula proporcional de bloque servo pilotado comandada en corriente 0–650 mA para dosificar pilotaje de cilindros e implementos.',
    principle:
      'Presenta bobina de 23 Ω nominales. Al variar la corriente modulada PWM entre 0 mA y 650 mA modula proporcionalmente la presión piloto de 0 % a 100 %.',
    specs: [
      { label: 'Resistencia de bobina (entre agujas)', value: '23 Ω' },
      { label: 'Corriente de trabajo', value: '0 a 650 mA' },
      { label: 'Tensión nominal de módulo', value: '24–26 VDC' },
    ],
    pins: [
      { pin: 'Aguja 1', signal: 'Señal proporcional PWM', measurable: '0–650 mA desde controlador' },
      { pin: 'Aguja 2', signal: 'Retorno 0 VDC', measurable: '0 VDC' },
    ],
    diagnostics: ['Con conector desconectado medir resistencia entre Aguja 1 y Aguja 2: debe marcar ~23 Ω. Lectura 0 Ω indica bobina en corto; OL indica bobina quemada/abierta.'],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Configure iMinProp=0 y iMaxProp=0.65 en el controlador SP-HYD-47 para lograr barrido 0–100 % exacto.',
  },

  valve_prop_pump_650: {
    defId: 'valve_prop_pump_650',
    title: 'VALVE-PROP-PUMP-650 — Válvula Proporcional de Bomba (23 Ω, 150–650 mA)',
    family: 'Actuadores y Electroválvulas Hidráulicas',
    signalType: 'Solenoide proporcional 23 Ω · 150–650 mA',
    typicalCodes: '-3Y2, -3Y3, -3Y6 (lado LH), -4Y2, -4Y3, -4Y6 (lado RH)',
    connectorInfo: 'Conector DIN 43650 2 pines',
    summary:
      'Válvula proporcional montada sobre bombas hidráulicas principales para regulación de ángulo de plato y par.',
    principle:
      'Inicia apertura en el umbral de 150 mA y alcanza caudal/regulación máxima a 650 mA con bobina de 23 Ω.',
    specs: [
      { label: 'Resistencia de bobina', value: '23 Ω' },
      { label: 'Corriente umbral (0 %) / máxima (100 %)', value: '150 mA a 650 mA' },
    ],
    pins: [
      { pin: 'Aguja 1', signal: 'Corriente de mando', measurable: '150–650 mA' },
      { pin: 'Aguja 2', signal: 'Retorno', measurable: '0 VDC' },
    ],
    diagnostics: ['Verificar 23 Ω en reposo y ausencia de derivación a carcasa (> 1 MΩ).'],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Úsela con SP-HYD-47 ajustando iMinProp=0.15 A y iMaxProp=0.65 A.',
  },

  valve_prop_reg_820: {
    defId: 'valve_prop_reg_820',
    title: 'VALVE-PROP-REG-820 — Válvula de Regulación de Bombas (23 Ω, 150–820 mA)',
    family: 'Actuadores y Electroválvulas Hidráulicas',
    signalType: 'Solenoide proporcional extendido 23 Ω · 150–820 mA',
    typicalCodes: '-3Y1 (LH), -4Y1 (RH)',
    connectorInfo: 'Conector DIN 2 pines',
    summary:
      'Válvula electroproporcional maestra de regulación de grupo de bombas (bancos izquierdo LH y derecho RH).',
    principle:
      'Opera con bobina de 23 Ω y rango ampliado de corriente de 150 mA hasta 820 mA para control maestro de potencia.',
    specs: [
      { label: 'Resistencia de bobina', value: '23 Ω' },
      { label: 'Corriente operativa', value: '150 mA a 820 mA' },
    ],
    pins: [
      { pin: 'Aguja 1', signal: 'Corriente de regulación', measurable: '150–820 mA' },
      { pin: 'Aguja 2', signal: 'Retorno', measurable: '0 VDC' },
    ],
    diagnostics: ['Comprobar 23 Ω entre bornes y corriente estable con dither bajo carga.'],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Pruebe con iMaxProp=0.82 A en SP-HYD-47 y observe la barra verde de apertura llegar al 100 % a 820 mA.',
  },

  valve_onoff_24v: {
    defId: 'valve_onoff_24v',
    title: 'SOL-ONOFF-24V — Electroválvula Todo/Nada 24 VDC (24 Ω)',
    family: 'Actuadores y Electroválvulas Hidráulicas',
    signalType: 'Solenoide ON/OFF 24 VDC (24 Ω)',
    typicalCodes: 'Genérico todo/nada 24 VDC',
    connectorInfo: 'Conector DIN 43650 2 pines',
    summary: 'Electroválvula solenoide estándar todo/nada 24 VDC de 24 Ω (~1 A nominal).',
    principle: 'Conmuta apertura total al superar 14 V de activación y desenergiza bajo 6 V.',
    specs: [
      { label: 'Resistencia de bobina', value: '24 Ω' },
      { label: 'Umbral activación / caída', value: '14 V ON / 6 V OFF' },
    ],
    pins: [
      { pin: 'Pin 1 (+)', signal: '+24 VDC mando', measurable: '+24 VDC activa' },
      { pin: 'Pin 2 (-)', signal: '0 VDC retorno', measurable: '0 VDC' },
    ],
    diagnostics: ['Verificar 24 Ω en bobina y presencia de diodo de rueda libre en paralelo si la conmuta un relé.'],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Conéctela a la salida DO_ON de un controlador o al contacto de un relé 24 V.',
  },

  valve_onoff_19r: {
    defId: 'valve_onoff_19r',
    title: 'VALVE-ONOFF-19R — Electroválvula de Seguridad Contacto Asiento (19 Ω)',
    family: 'Actuadores y Electroválvulas Hidráulicas',
    signalType: 'Solenoide ON/OFF 24 VDC (bobina 19 Ω)',
    typicalCodes: '-2Y18 (bloque servo de válvula de contacto del asiento)',
    connectorInfo: 'Conector 2 pines en bloque servo',
    summary:
      'Electroválvula de corte de servopresión comandada por el interruptor de contacto del asiento (-2S6).',
    principle:
      'Solo recibe +24 VDC cuando el operador está sentado; habilita la presión piloto hacia joysticks y pedales.',
    specs: [
      { label: 'Resistencia de bobina', value: '19 Ω (~1,26 A a 24 V)' },
      { label: 'Tensión de trabajo', value: '24 VDC' },
    ],
    pins: [
      { pin: 'Aguja 1', signal: '+24 VDC desde interruptor asiento', measurable: '24 VDC para activar válvula' },
      { pin: 'Aguja 2', signal: '0 VDC', measurable: '0 VDC' },
    ],
    diagnostics: ['Medir 19 Ω entre agujas 1 y 2. Si hay 24 V en Aguja 1 y no habilita piloto, revisar solenoide mecánico/bobina.'],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Conéctela en serie con SW-SEAT-24V a +24 V para simular el bloqueo de seguridad del operador.',
  },

  valve_onoff_26r: {
    defId: 'valve_onoff_26r',
    title: 'VALVE-ONOFF-26R — Electroválvula de Tensado de Oruga (26 Ω)',
    family: 'Actuadores y Electroválvulas Hidráulicas',
    signalType: 'Solenoide ON/OFF 24 VDC (bobina 26 Ω)',
    typicalCodes: '-2Y20 (bloque servo de válvula de tensado de oruga)',
    connectorInfo: 'Conector 2 pines en bloque hidráulico de tren de rodaje',
    summary:
      'Electroválvula todo/nada de 24 VDC que habilita el circuito hidráulico de tensado de las cadenas/orugas.',
    principle:
      'Al energizar la bobina de 26 Ω con 24 VDC (~0,92 A) conmuta el carrete de tensado.',
    specs: [
      { label: 'Resistencia de bobina', value: '26 Ω' },
      { label: 'Corriente nominal a 24 V', value: '≈ 0,92 A' },
    ],
    pins: [
      { pin: 'Aguja 1', signal: '+24 VDC para activar', measurable: '+24 VDC' },
      { pin: 'Aguja 2', signal: '0 VDC retorno', measurable: '0 VDC' },
    ],
    diagnostics: ['Medir resistencia de 26 Ω entre agujas con el conector retirado.'],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Pruebe activación desde un interruptor ROCKER-1P-MOM-LED o salida DO.',
  },

  // =========================================================================
  // 8. RELÉS, DIODOS Y CONVERSOR DC-DC 24 V -> 12 V
  // =========================================================================
  relay_spdt_iec_24v: {
    defId: 'relay_spdt_iec_24v',
    title: 'RELAY-SPDT-24V — Relé Simple Riel DIN 24 VDC (11/12/14)',
    family: 'Relés, Protección y Conversión 24 V',
    signalType: 'Relé electromecánico 1 contacto conmutado SPDT (24 VDC)',
    typicalCodes: '-1K1, -1K2, -1K4, -1K25, -1K32, -2K1..-2K4, -3K1..-6K1',
    connectorInfo: 'Zócalo riel DIN (bobina A1/A2, contacto 11 COM, 12 NC, 14 NO)',
    summary:
      'Relé auxiliar estándar y formato delgado en riel DIN con un contacto inversor para maniobra e interconexión de tableros de 24 VDC.',
    principle:
      'Al aplicar 24 VDC entre A1 y A2, la armadura conmuta el común 11 desde 12 (NC) hacia 14 (NO).',
    specs: [
      { label: 'Tensión nominal de bobina', value: '24 VDC (activación ≥ 16 V)' },
      { label: 'Nomenclatura IEC', value: 'A1/A2 bobina · 11 COM · 12 NC · 14 NO' },
    ],
    pins: [
      { pin: 'A1 / A2', signal: 'Bobina 24 VDC / 0 V', measurable: '24 V activa / 0 V reposo' },
      { pin: '11 (COM)', signal: 'Común de contacto', measurable: 'Cerrado con 12 en reposo' },
      { pin: '14 (NO)', signal: 'Contacto normalmente abierto', measurable: 'Continuidad con 11 al energizar' },
      { pin: '12 (NC)', signal: 'Contacto normalmente cerrado', measurable: 'Continuidad con 11 sin energizar' },
    ],
    diagnostics: ['Comprobar diodo de rueda libre en paralelo a A1-A2 y caída de tensión < 0,1 V entre 11 y 14 cuando cierra.'],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Ideal para maniobras de enclavamiento y multiplicación de señales de sensores de nivel o presostatos.',
  },

  relay_dpdt_24v: {
    defId: 'relay_dpdt_24v',
    title: 'RELAY-DPDT-24V — Relé Doble Contacto Riel DIN 24 VDC (11-14 / 21-24)',
    family: 'Relés, Protección y Conversión 24 V',
    signalType: 'Relé electromecánico doble contacto conmutado DPDT (24 VDC)',
    typicalCodes: '-1K5, -1K5.1, -1K6, -1K15..-1K18, -1K26, -1K30, -3K2, -3K3, -4K2, -4K3, -5K1, -5K9',
    connectorInfo: 'Zócalo riel DIN 8 terminales',
    summary:
      'Relé auxiliar de doble inversor aislado galvánicamente para conmutar dos circuitos simultáneos desde una sola señal de mando.',
    principle:
      'Al energizar A1/A2 a 24 VDC, conmutan simultáneamente el juego 1 (11→14, abre 11–12) y el juego 2 (21→24, abre 21–22).',
    specs: [
      { label: 'Bobina', value: '24 VDC (600 Ω, activación ≥ 16 V)' },
      { label: 'Contactos', value: '2 juegos inversores independientes (11/12/14 y 21/22/24)' },
    ],
    pins: [
      { pin: 'A1 / A2', signal: 'Bobina 24 VDC / 0 V', measurable: '24 VDC' },
      { pin: '11 / 14 / 12', signal: 'Contacto 1 (COM / NO / NC)', measurable: 'Conmutado en simultáneo' },
      { pin: '21 / 24 / 22', signal: 'Contacto 2 (COM / NO / NC)', measurable: 'Conmutado en simultáneo' },
    ],
    diagnostics: ['Verificar ambos pares 11–14 y 21–24 independientemente para descartar un contacto fogueado.'],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Permite enviar señal simultánea a una luz piloto en cabina y a una entrada digital del controlador.',
  },

  relay_bat_main_24v: {
    defId: 'relay_bat_main_24v',
    title: 'RELAY-BAT-MAIN-24V — Relé Principal de Batería 24 VDC',
    family: 'Relés, Protección y Conversión 24 V',
    signalType: 'Relé de potencia SPST-NO de servicio pesado',
    typicalCodes: '-1K0.1, -1K0.2',
    connectorInfo: 'Borneras de mando A1/A2 y pernos de alta corriente 1–2',
    summary:
      'Relé principal de batería encargado de conectar el bus principal de 24 VDC de la máquina al girar la llave de contacto.',
    principle:
      'Cuando A1 recibe +24 VDC desde el circuito de llave de encendido y A2 está a masa, cierra el puente de potencia de muy baja resistencia entre los bornes 1 y 2.',
    specs: [
      { label: 'Bobina', value: '24 VDC (48 Ω)' },
      { label: 'Contacto principal 1–2', value: 'SPST-NO alta capacidad (~2 mΩ)' },
    ],
    pins: [
      { pin: 'A1 / A2', signal: 'Mando 24 VDC / 0 V', measurable: '+24 VDC al activar llave' },
      { pin: '1 / 2', signal: 'Bornes de potencia batería', measurable: 'Continuidad entre 1 y 2 con relé activo' },
    ],
    diagnostics: ['Medir caída de tensión entre contacto 1 y contacto 2 bajo carga: valores > 0,3 V indican sulfatación o desgaste interno.'],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Úselo como interruptor maestro de alimentación del tablero general.',
  },

  relay_pwr_150a: {
    defId: 'relay_pwr_150a',
    title: 'RELAY-PWR-150A — Relé de Potencia 24 VDC máx. 150 A',
    family: 'Relés, Protección y Conversión 24 V',
    signalType: 'Contactor solenoide SPST-NO 24 V / 150 A',
    typicalCodes: '-1K8, -1K24',
    connectorInfo: 'Chasis cilíndrico con bornes roscados de potencia y bobina',
    summary:
      'Relé solenoide de alta corriente continua hasta 150 A para barras principales de distribución o arranque auxiliar.',
    principle: 'Bobina 24 VDC (60 Ω) que cierra puente de potencia 1–2 de baja impedancia.',
    specs: [
      { label: 'Capacidad continua', value: '150 A máx. @ 24 VDC' },
      { label: 'Bobina', value: '24 VDC (60 Ω)' },
    ],
    pins: [
      { pin: 'A1 / A2', signal: 'Bobina +24 V / 0 V', measurable: '+24 VDC' },
      { pin: '1 / 2', signal: 'Potencia 150 A', measurable: 'Continuidad cuando activo' },
    ],
    diagnostics: ['Revisar torque de pernos de potencia 1–2 y diodo de protección contra picos inductivos en bobina.'],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Ideal para maniobra de cargas pesadas o desconexión de bancos auxiliares.',
  },

  relay_pwr_50a: {
    defId: 'relay_pwr_50a',
    title: 'RELAY-PWR-50A — Relé de Potencia 24 VDC máx. 50 A',
    family: 'Relés, Protección y Conversión 24 V',
    signalType: 'Contactor solenoide SPST-NO 24 V / 50 A',
    typicalCodes: '-1K19, -1K20',
    connectorInfo: 'Chasis metálico con bornes de potencia 50 A',
    summary:
      'Relé de potencia intermedio para cargas de hasta 50 A en circuitos de 24 VDC (precalentamiento, bombas auxiliares o ventiladores).',
    principle: 'Cierra contacto principal 1–2 al recibir 24 VDC en A1/A2.',
    specs: [
      { label: 'Capacidad continua', value: '50 A máx. @ 24 VDC' },
      { label: 'Bobina', value: '24 VDC (96 Ω)' },
    ],
    pins: [
      { pin: 'A1 / A2', signal: 'Bobina +24 V / 0 V', measurable: '+24 VDC' },
      { pin: '1 / 2', signal: 'Contacto 50 A', measurable: 'Continuidad cuando activo' },
    ],
    diagnostics: ['Verificar tensión en A1-A2 y continuidad entre 1 y 2.'],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Conecte una carga inductiva o resistiva de alta potencia a través de 1–2.',
  },

  diode_term_din: {
    defId: 'diode_term_din',
    title: 'DIODE-TERM-DIN — Diodo de Bornera Riel DIN (Vf ≈ 0,64 V)',
    family: 'Relés, Protección y Conversión 24 V',
    signalType: 'Diodo rectificador / supresor de rueda libre',
    typicalCodes: 'V55, V55.1, V56, V56.1, -1K8, -1K10, -1K11',
    connectorInfo: 'Bornera portadiodo riel DIN (1 Ánodo → 2 Cátodo)',
    summary:
      'Diodo modular en bornera empleado para desacoplo lógico entre ramas (evitar realimentaciones inversas) y supresión de picos en bobinas de relés.',
    principle:
      'Conduce en polarización directa (Ánodo → Cátodo) con caída típica de ~0,63–0,65 V y bloquea en polarización inversa.',
    specs: [
      { label: 'Caída directa típica (prueba diodo)', value: '≈ 0,64 V' },
      { label: 'Resistencia directa dinámica', value: '0,05 Ω' },
    ],
    pins: [
      { pin: 'A (Ánodo)', signal: 'Terminal positivo', measurable: '0,64 V en prueba diodo hacia K' },
      { pin: 'K (Cátodo)', signal: 'Terminal banda/cátodo', measurable: 'OL en polarización inversa' },
    ],
    diagnostics: [
      'Con multímetro en modo Diodo (equipo apagado): debe medir ~0,637 V en sentido directo y OL (circuito abierto) al invertir puntas.',
      'Lectura 0,000 V en ambos sentidos indica diodo en cortocircuito (dañado).',
    ],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Colóquelo en antiparalelo sobre bobinas de relés 24 V o para aislar señales de retorno.',
  },

  diode_dual_mod: {
    defId: 'diode_dual_mod',
    title: 'DIODE-DUAL-MOD — Módulo Doble Diodo de Potencia',
    family: 'Relés, Protección y Conversión 24 V',
    signalType: 'Bloque dual de 2 diodos independientes en chasis',
    typicalCodes: '-1V1, -1V2, -2V1, -3H5, -3H6, -3V1..-3V3, -4H5, -4H6, -4V1..-4V3, -5V1..-5V3',
    connectorInfo: 'Bloque atornillable de 4 terminales (A1/K1 y A2/K2)',
    summary:
      'Módulo encapsulado con dos diodos de potencia independientes para aislamiento de bombas, válvulas y circuitos de emergencia.',
    principle:
      'Contiene dos ramas independientes A1→K1 y A2→K2 con caída directa de ~0,64 V cada una.',
    specs: [
      { label: 'Topología interna', value: '2 diodos independientes en un solo bloque' },
      { label: 'Caída directa típica', value: '≈ 0,64 V por diodo' },
    ],
    pins: [
      { pin: 'A1 / K1', signal: 'Diodo superior', measurable: '~0,64 V directo / OL inverso' },
      { pin: 'A2 / K2', signal: 'Diodo inferior', measurable: '~0,64 V directo / OL inverso' },
    ],
    diagnostics: [
      'Probar cada diodo por separado con multímetro en escala de diodo: 0,63–0,65 V directo y OL en inverso. Cero voltios indica diodo en corto.',
    ],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Útil para implementar diodos OR-ing de doble alimentación 24 V o descarga de dos solenoides.',
  },

  dcdc_24v_12v: {
    defId: 'dcdc_24v_12v',
    title: 'DCDC-24V-12V — Conversor de Tensión 24 VDC / 12 VDC',
    family: 'Relés, Protección y Conversión 24 V',
    signalType: 'Fuente reductora regulada DC-DC 24 V → 12 V',
    typicalCodes: '-1A10, -6A1',
    connectorInfo: 'Dos conectores de 2 pines: Enchufe 1 (24V+/24V-) y Enchufe 2 (12V+/12V-)',
    summary:
      'Conversor electrónico conmutado que reduce la tensión principal de 24 VDC de la máquina a 12 VDC estabilizados para equipos auxiliares de cabina (radio, pantallas, accesorios).',
    principle:
      'Al superar el umbral de encendido en la entrada (≥ 18 VDC entre 24V+ y 24V-), regula la salida entre 12V+ y 12V- a 12,0 VDC estables, reflejando la potencia demandada por la carga.',
    specs: [
      { label: 'Entrada nominal', value: '24 VDC (umbral mínimo 18 VDC)' },
      { label: 'Salida regulada', value: '12,0 VDC estables' },
      { label: 'Impedancia de salida', value: '0,02 Ω' },
    ],
    pins: [
      { pin: '24V+ (Enchufe 1+)', signal: 'Entrada positiva batería', measurable: '+24 VDC' },
      { pin: '24V- (Enchufe 1-)', signal: 'Negativo entrada 0 V', measurable: '0 VDC' },
      { pin: '12V+ (Enchufe 2+)', signal: 'Salida regulada +12 V', measurable: '+12,0 VDC' },
      { pin: '12V- (Enchufe 2-)', signal: 'Retorno 0 V salida', measurable: '0 VDC' },
    ],
    diagnostics: [
      'Si no hay 12 V en el enchufe 2, confirmar primero presencia de +24 VDC efectivos en el enchufe 1 bajo carga.',
    ],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Alimente 24V+/24V- con 24 V y conecte una lámpara de 12 V (LAMP-12V) o voltímetro entre 12V+ y 12V-.',
  },

  // =========================================================================
  // DISPOSITIVOS INDUSTRIALES YA EXISTENTES COMPLEMENTARIOS
  // =========================================================================
  sensor_volt_02_48v: {
    defId: 'sensor_volt_02_48v',
    title: 'SENS-V-02-48 — Transmisor Ratiométrico 3 Hilos 0,2–4,8 V',
    family: 'Sensores Analógicos de Tensión',
    signalType: 'Analógica 0,2–4,8 VDC (3 hilos)',
    typicalCodes: 'Sensores de presión/posición alimentados por VREF +5 V / +8 V / +10 V',
    connectorInfo: 'Conector 3 pines (V+, OUT, GND)',
    summary: 'Transmisor analógico ratiométrico de 3 hilos para conexión directa a entradas AI_V de controladores industriales.',
    principle: 'Convierte 0–250 bar en tensión lineal de 0,2 V a 4,8 V.',
    specs: [
      { label: 'Salida analógica', value: '0,2 VDC a 4,8 VDC' },
      { label: 'Rango por defecto', value: '0 a 250 bar' },
    ],
    pins: [
      { pin: 'V+', signal: 'Alimentación VREF (≥ 4 V)', measurable: '+5 V' },
      { pin: 'OUT', signal: 'Señal 0,2–4,8 V', measurable: '0,2–4,8 VDC' },
      { pin: 'GND', signal: 'Masa señal', measurable: '0 VDC' },
    ],
    diagnostics: ['Lecturas < 0,15 V o > 4,85 V indican falla de cableado o cortocircuito a alimentación.'],
    safetyNotes: SAFETY_ANALOG,
    simuplantGuide: 'Conecte V+ a la salida VREF de un controlador industrial y OUT a la entrada AI_V.',
  },

  ctrl_mobile_hyd: {
    defId: 'ctrl_mobile_hyd',
    title: 'SP-HYD-47 — Controlador Electrónico Móvil Hidráulico (IEC 61131-3)',
    family: 'Controladores Industriales y Móviles',
    signalType: 'Controlador multipropósito 24 VDC con E/S configurables',
    typicalCodes: '-2A1 (Controlador Servo), -3A1 (LH), -4A1 (RH), -5A1 (Auxiliar)',
    connectorInfo: 'Conectores multipin de arnés de control (E/S ampliables en Propiedades)',
    summary:
      'Controlador industrial de arquitectura abierta con alimentación 8–32 VDC, salida VREF regulada, entradas 4–20 mA / 0,2–4,8 V / PWM / Frecuencia / DI y salidas DO ON/OFF y PWM proporcional de lazo cerrado con dither.',
    principle:
      'Supervisa la corriente de entrada en un shunt interno de 250 Ω, normaliza el comando (0–100 %) y regula la corriente media de la electroválvula proporcional mediante control PI y señal dither sinusoidal superpuesta.',
    specs: [
      { label: 'Alimentación', value: '8,5 a 32 VDC' },
      { label: 'Shunt interno 4–20 mA', value: '250 Ω' },
      { label: 'Control proporcional PWM_P', value: 'Lazo cerrado PI + dither configurable' },
    ],
    pins: [
      { pin: 'V+ / GND', signal: 'Alimentación principal 24 VDC', measurable: '24 VDC' },
      { pin: 'Entradas configurables', signal: '4-20 mA, 0.2-4.8 V, IN_PWM, IN_FRQ, DI', measurable: 'Según tipo de canal' },
      { pin: 'Salidas configurables', signal: 'VREF, DO_ON, PWM_P proporcional', measurable: 'Según carga conectada' },
    ],
    diagnostics: [
      'En el símbolo del simulador se muestra en vivo: falla (< 3,2 mA o > 21,5 mA), comando %, estado DO y corriente real en mA en PWM_P.',
      'Puede agregar o quitar canales de entrada y salida en la pestaña "Entradas / Salidas" al editar el componente.',
    ],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide: 'Haga doble clic sobre el controlador para abrir Parámetros o añadir más entradas y salidas.',
  },

  plc_s7_400: {
    defId: 'plc_s7_400',
    title: 'PLC-400 — PLC Modular de Gran Bastidor (Perfil S7-400 / IEC 61131-3)',
    family: 'PLCs Modulares (Perfil S7 / IEC 61131-3)',
    signalType: 'DI 24 V (I0.x), DO 24 V (Q0.x), AI 4–20 mA / 0–10 V (IW256..), AO (QW256..)',
    typicalCodes: 'PLC1, CPU 41x, Rack 0 Slot 2/3, Tarjetas SM421 / SM422 / SM431 / SM432',
    connectorInfo: 'Bastidor modular 24 VDC con pines E/S ampliables (I, Q, IW, QW)',
    summary:
      'PLC modular de arquitectura abierta con perfil funcional equivalente a la serie Siemens S7-400. Permite simular programas en Ladder (KOP/LAD), SCL e importación AWL/STL 100 % en el navegador o enlazarse en vivo (Online) con STEP 7 / PLCSIM / NetToPLCsim.',
    principle:
      'Lee los voltajes reales de los bornes de entrada (umbral lógico > 15 V en DI 24V; escalado estándar 0..27648 en AI 4–20 mA con shunt de 250 Ω y detección de rotura de hilo < 3,6 mA -> -32768), ejecuta el ciclo OB1 cada T_scan y actualiza las salidas físicas DO/AO.',
    specs: [
      { label: 'Alimentación principal (L+ / M)', value: '24 VDC (mín. 18 VDC)' },
      { label: 'Entradas Digitales DI 24V', value: '0 < 5 V / 1 > 15 V (histéresis, 4,7 kΩ)' },
      { label: 'Entradas Analógicas AI', value: '0..27648 cuentas (4–20 mA shunt 250 Ω / 0–10 V)' },
      { label: 'Rotura de hilo 4–20 mA', value: '< 3,6 mA → -32768 (activa LED SF)' },
      { label: 'Modos de ejecución', value: 'Ladder (KOP), SCL (IEC 61131-3), Online S7/TIA' },
    ],
    pins: [
      { pin: 'L+ (+24V) / M (0V)', signal: 'Alimentación CPU y fuente de salidas DO', measurable: '24 VDC' },
      { pin: 'I0.0 .. I0.3', signal: 'Entradas digitales 24 VDC (ampliables)', measurable: '0 V o +24 V' },
      { pin: 'IW256 / IW258', signal: 'Entradas analógicas 4–20 mA / 0–10 V', measurable: '0..27648 cuentas' },
      { pin: 'Q0.0 .. Q0.3', signal: 'Salidas digitales PNP 24 VDC', measurable: '+24 V activo / 0 V' },
      { pin: 'QW256', signal: 'Salida analógica 0–10 V / 4–20 mA', measurable: '0..10 V o 4..20 mA' },
    ],
    diagnostics: [
      'LED PWR verde: tensión L+-M ≥ 18 VDC. LED RUN verde: CPU ejecutando OB1. LED STOP ámbar: CPU detenida (salidas en 0).',
      'LED SF rojo: error de sintaxis SCL o rotura de hilo (< 3,6 mA) en canal AI 4–20 mA.',
      'LED BF parpadeante/rojo: modo Online seleccionado sin conexión activa con el puente local `npm run bridge`.',
    ],
    safetyNotes: SAFETY_SWITCH_POWER,
    simuplantGuide:
      'Haz clic derecho sobre el PLC → "Programar PLC / Online..." para abrir el editor Ladder/SCL, la Watch Table o la conexión STEP 7 / TIA Portal.',
  },
};

interface SemiSheetSeed {
  title: string;
  family: string;
  pkg: string;
  ratings: string;
  summary: string;
  principle: string;
  specs: DatasheetSpecRow[];
  pins: DatasheetPinRow[];
  guide: string;
}

const PINS_IGBT_TO247: DatasheetPinRow[] = [
  { pin: 'Pin 1 (G)', signal: 'Compuerta aislada (Gate)', measurable: 'Umbral Vge(th), máx. ±20 V típico (driver recomendado +15 V / 0..-8 V)' },
  { pin: 'Pin 2 (C)', signal: 'Colector (Collector)', measurable: 'Conectado al bus positivo o nodo de carga / aleta dorsal' },
  { pin: 'Pin 3 (E)', signal: 'Emisor (Emitter)', measurable: 'Retorno de potencia y referencia Kelvin para Vge' },
];

const PINS_MOSFET_3P: DatasheetPinRow[] = [
  { pin: 'Pin 1 (G)', signal: 'Compuerta (Gate)', measurable: 'Alta impedancia (> 10 MΩ), excitación lógica o 10–12 V' },
  { pin: 'Pin 2 (D)', signal: 'Drenador (Drain)', measurable: 'Terminal principal de potencia hacia carga / bus DC' },
  { pin: 'Pin 3 (S)', signal: 'Fuente (Source)', measurable: 'Referencia de retorno y ánodo/cátodo del diodo de cuerpo' },
];

const PINS_HALF_BRIDGE_5: DatasheetPinRow[] = [
  { pin: 'DC+ (1)', signal: 'Colector IGBT Superior (C1) / Cátodo D1', measurable: '+VBUS DC del enlace de potencia' },
  { pin: 'DC- (2)', signal: 'Emisor IGBT Inferior (E2) / Ánodo D2', measurable: '0 V / Retorno negativo del bus DC' },
  { pin: 'OUT (3)', signal: 'Punto medio AC (E1 / C2)', measurable: 'Salida conmutada hacia carga inductiva o devanado de motor' },
  { pin: 'GH / GL', signal: 'Compuertas aisladas High/Low', measurable: '+15 V ON / 0 V OFF con tiempo muerto (dead-time)' },
];

const SEMICONDUCTOR_SEEDS: Record<string, SemiSheetSeed> = {
  igbt_irg4pc50: {
    title: 'IRG4PC50U — IGBT Ultrarrápido 600 V 55 A (Sin diodo interno)',
    family: 'IGBT Discreto de Potencia (Generation 4 — Infineon / IR)',
    pkg: 'TO-247AC (3 pines)',
    ratings: 'Vces = 600 V · Ic = 55 A (@25°C) / 27 A (@100°C)',
    summary: 'IGBT discreto ultrarrápido de 600 V sin diodo antiparalelo integrado, optimizado para topologías SMPS, PFC y etapas donde se coloca un diodo externo separado (ej. MUR1560).',
    principle: 'Bloquea en inversa sin conducir entre E y C cuando Vge < Vge(th). Para cargas inductivas conmutadas debe conectarse un diodo ultrarrápido externo en antiparalelo o usar su variante coempaquetada IRG4PC50UD.',
    specs: [
      { label: 'Tensión Colector-Emisor (Vces)', value: '600 V' },
      { label: 'Corriente continua (Ic)', value: '55 A (@25 °C) / 27 A (@100 °C)' },
      { label: 'Umbral Vge(th)', value: '3,0 – 6,0 V (típ. 4,5 V)' },
      { label: 'Vce(sat) típica', value: '1,65 V (@27 A, Vge = 15 V)' },
      { label: 'Diodo antiparalelo integrado', value: 'NO (requiere diodo externo en carga inductiva)' },
    ],
    pins: PINS_IGBT_TO247,
    guide: 'Excita Gate con +15 V respecto a Emisor. Si conmutas bobinas o motores, añade un diodo MUR1560 externo en paralelo inverso o elige IRG4PC50UD.',
  },
  igbt_irg4pc50ud: {
    title: 'IRG4PC50UD — IGBT Ultrarrápido 600 V 55 A con Diodo HEXFRED',
    family: 'IGBT CoPack con Diodo Antiparalelo (Infineon / IR)',
    pkg: 'TO-247AC (3 pines)',
    ratings: 'Vces = 600 V · Ic = 55 A (@25°C) / 27 A (@100°C)',
    summary: 'Versión coempaquetada del IRG4PC50U que integra en el mismo encapsulado un diodo ultrarrápido HEXFRED de recuperación suave en antiparalelo (Emisor → Colector).',
    principle: 'Cuando Vge ≥ Vge(th) conduce de C→E con Vce(sat) ≈ 1,65 V; cuando se invierte la polaridad (V_EC > Vf ≈ 1,4 V), el diodo HEXFRED integrado da camino libre a la corriente inductiva.',
    specs: [
      { label: 'Tensión Colector-Emisor (Vces)', value: '600 V' },
      { label: 'Corriente continua (Ic)', value: '55 A (@25 °C) / 27 A (@100 °C)' },
      { label: 'Umbral Vge(th)', value: '3,0 – 6,0 V (típ. 4,5 V)' },
      { label: 'Vce(sat) / Vf diodo', value: '1,65 V / 1,4 V (diodo HEXFRED integrado)' },
    ],
    pins: PINS_IGBT_TO247,
    guide: 'Ideal para brazos inversores y choppers con carga inductiva sin necesidad de diodo externo.',
  },
  igbt_ikw40n120: {
    title: 'IKW40N120H3 — IGBT HighSpeed 3 1200 V 40 A + Diodo Antiparalelo',
    family: 'IGBT DuoPack HighSpeed 3 (Infineon)',
    pkg: 'PG-TO-247-3',
    ratings: 'Vces = 1200 V · Ic = 40 A (@100°C)',
    summary: 'IGBT Trench Fieldstop de 1200 V / 40 A con diodo EmCon rápido integrado en antiparalelo para inversores industriales, soldadoras y UPS.',
    principle: 'Combina bajas pérdidas de conmutación del canal IGBT con conducción inversa de Emisor a Colector a través del diodo integrado (Vf típico 1,8 V @ 20 A / 2,4 V @ 40 A).',
    specs: [
      { label: 'Tensión Colector-Emisor (Vces)', value: '1200 V' },
      { label: 'Corriente nominal (Ic)', value: '40 A (@100 °C)' },
      { label: 'Umbral Vge(th)', value: '5,0 – 6,5 V (típ. 5,8 V)' },
      { label: 'Vce(sat) @ 40 A, 15 V', value: '2,05 V típ. (2,40 V máx.)' },
      { label: 'Vf diodo antiparalelo', value: '1,80 V (@20 A) / 2,40 V (@40 A)' },
    ],
    pins: PINS_IGBT_TO247,
    guide: 'Verifica el diodo antiparalelo dibujado en el símbolo: polarizado de Emisor hacia Colector con conducción activa en la simulación MNA.',
  },
  igbt_fga25n120: {
    title: 'FGA25N120ANTD — IGBT 1200 V 25 A NPT Trench + Diodo',
    family: 'IGBT NPT Trench con Diodo Integrado (ON Semiconductor)',
    pkg: 'TO-3P',
    ratings: 'Vces = 1200 V · Ic = 25 A (@100°C) / 50 A (@25°C)',
    summary: 'IGBT de 1200 V con diodo antiparalelo integrado diseñado para calentamiento por inducción, microondas industriales y variadores.',
    principle: 'Conduce C→E por canal IGBT con Vge(th) ≈ 5,5 V y retorna corriente inversa E→C mediante su diodo interno.',
    specs: [
      { label: 'Tensión Colector-Emisor (Vces)', value: '1200 V' },
      { label: 'Corriente continua (Ic)', value: '25 A (@100 °C) / 50 A (@25 °C)' },
      { label: 'Umbral Vge(th)', value: '3,5 – 7,5 V (típ. 5,5 V)' },
      { label: 'Vce(sat) / Vf diodo', value: '2,0 V típ. (@25 A) / ~1,8 V' },
    ],
    pins: PINS_IGBT_TO247,
    guide: 'Útil para etapas resonantes de inducción o puentes de alta tensión DC (hasta 800 VDC).',
  },
  igbt_stgw30h60: {
    title: 'STGW30H60DFB — IGBT High Speed 600 V 30 A + Diodo',
    family: 'IGBT Trench Gate Field-Stop Serie HB (STMicroelectronics)',
    pkg: 'TO-247',
    ratings: 'Vces = 600 V · Ic = 30 A (@100°C)',
    summary: 'IGBT de alta velocidad de 600 V 30 A con diodo de recuperación ultrarrápida coempaquetado para conmutación de 16–60 kHz.',
    principle: 'Ofrece Vce(sat) reducida de 1,55 V típ. y diodo antiparalelo integrado con Vf ≈ 2,0 V @ 30 A.',
    specs: [
      { label: 'Tensión Colector-Emisor (Vces)', value: '600 V' },
      { label: 'Corriente nominal (Ic)', value: '30 A (@100 °C)' },
      { label: 'Umbral Vge(th)', value: '5,0 – 7,0 V (típ. 6,0 V)' },
      { label: 'Vce(sat) / Vf diodo', value: '1,55 V típ. / 2,0 V típ.' },
    ],
    pins: PINS_IGBT_TO247,
    guide: 'Conecta Gate a un driver PWM de 15 V y usa el diodo interno para descarga segura de inductancias.',
  },
  igbt_igw50n60: {
    title: 'IGW50N60T — IGBT TrenchStop 600 V 50 A (Sin diodo interno)',
    family: 'IGBT TRENCHSTOP Discreto (Infineon)',
    pkg: 'PG-TO-247-3',
    ratings: 'Vces = 600 V · Ic = 50 A (@100°C)',
    summary: 'IGBT individual sin diodo antiparalelo (prefijo IGW de Infineon) de baja Vce(sat) = 1,5 V para PFC, UPS y choppers.',
    principle: 'Al no incorporar diodo antiparalelo interno, bloquea tensión inversa E→C. La versión homóloga con diodo integrado es IKW50N60T.',
    specs: [
      { label: 'Tensión Colector-Emisor (Vces)', value: '600 V' },
      { label: 'Corriente nominal (Ic)', value: '50 A (@100 °C)' },
      { label: 'Umbral Vge(th)', value: '5,0 – 6,5 V (típ. 5,8 V)' },
      { label: 'Vce(sat) @ 50 A', value: '1,50 V típ. (1,95 V máx.)' },
      { label: 'Diodo antiparalelo integrado', value: 'NO (para versión con diodo usar IKW50N60T)' },
    ],
    pins: PINS_IGBT_TO247,
    guide: 'Si requieres rueda libre integrada en el mismo encapsulado, selecciona IKW50N60T.',
  },
  igbt_ikw50n60: {
    title: 'IKW50N60T — IGBT DuoPack TrenchStop 600 V 50 A + Diodo EmCon',
    family: 'IGBT DuoPack con Diodo Antiparalelo (Infineon)',
    pkg: 'PG-TO-247-3',
    ratings: 'Vces = 600 V · Ic = 50 A (@100°C)',
    summary: 'Versión DuoPack del IGW50N60T con diodo antiparalelo EmCon integrado en TO-247 para inversores y accionamientos.',
    principle: 'Vce(sat) de 1,50 V típ. y conducción inversa por diodo integrado EmCon (Vf ≈ 1,65 V @ 50 A).',
    specs: [
      { label: 'Tensión Colector-Emisor (Vces)', value: '600 V' },
      { label: 'Corriente nominal (Ic)', value: '50 A (@100 °C)' },
      { label: 'Umbral Vge(th)', value: '5,0 – 6,5 V (típ. 5,8 V)' },
      { label: 'Vce(sat) / Vf diodo', value: '1,50 V / 1,65 V' },
    ],
    pins: PINS_IGBT_TO247,
    guide: 'Adecuado para puentes H y variadores monofásicos/trifásicos de 230–400 VAC.',
  },
  igbt_rgw60ts65: {
    title: 'RGW60TS65 — IGBT Field Stop 650 V 30 A (60 A @25°C) + Diodo FRD',
    family: 'IGBT Field Stop Trench + FRD (ROHM Semiconductor)',
    pkg: 'TO-247N',
    ratings: 'Vces = 650 V · Ic = 60 A (@25°C) / 30 A (@100°C)',
    summary: 'IGBT de 650 V con diodo rápido FRD de recuperación suave integrado, diseñado para inversores solares, UPS y cargadores.',
    principle: 'Canal Trench Field-Stop de 1,5 V de saturación con diodo FRD integrado de Emisor a Colector.',
    specs: [
      { label: 'Tensión Colector-Emisor (Vces)', value: '650 V' },
      { label: 'Corriente continua (Ic)', value: '60 A (@25 °C) / 30 A (@100 °C)' },
      { label: 'Umbral Vge(th)', value: '5,0 – 7,0 V (típ. 6,0 V)' },
      { label: 'Vce(sat) / Vf diodo', value: '1,50 V típ. / 1,70 V' },
    ],
    pins: PINS_IGBT_TO247,
    guide: 'Soporta buses DC de hasta ~450 VDC con margen de 650 V y diodo antiparalelo integrado.',
  },
  igbt_hgtg30n60: {
    title: 'HGTG30N60A4D — IGBT SMPS 600 V 30 A + Diodo Hyperfast',
    family: 'IGBT Ultrarrápido SMPS con Diodo Hyperfast (ON Semi)',
    pkg: 'TO-247',
    ratings: 'Vces = 600 V · Ic = 60 A (@25°C) / 30 A (@100°C)',
    summary: 'IGBT de conmutación ultrarrápida hasta > 100 kHz con diodo Hyperfast antiparalelo integrado.',
    principle: 'Combina bajas colas de apagado en fuentes SMPS con diodo de recuperación hiperrápida (Vf ≈ 2,2 V @ 30 A).',
    specs: [
      { label: 'Tensión Colector-Emisor (Vces)', value: '600 V' },
      { label: 'Corriente continua (Ic)', value: '60 A (@25 °C) / 30 A (@100 °C)' },
      { label: 'Umbral Vge(th)', value: '4,5 – 7,0 V (típ. 5,2 V)' },
      { label: 'Vce(sat) / Vf diodo', value: '1,80 V típ. / 2,20 V típ.' },
    ],
    pins: PINS_IGBT_TO247,
    guide: 'Recomendado para convertidores hard-switching de alta frecuencia.',
  },
  igbt_skm100gb: {
    title: 'SKM100GB12T4 — Módulo Medio Puente SEMITRANS 2 (1200 V 100 A)',
    family: 'Módulo de Potencia Medio Puente IGBT4 + CAL4F (Semikron)',
    pkg: 'SEMITRANS 2 (Medio Puente, 5 terminales funcionales)',
    ratings: 'Vces = 1200 V · Ic(nom) = 100 A (@80°C)',
    summary: 'Módulo industrial medio puente compuesto por 2 IGBTs Trench4 en rama superior/inferior con sus respectivos 2 diodos antiparalelo CAL4F de recuperación suave.',
    principle: 'El IGBT superior conecta DC+ con OUT (activado por GH) y el inferior conecta OUT con DC- (activado por GL). Ambos incluyen diodos antiparalelo integrados (Vf ≈ 2,2 V @ 100 A).',
    specs: [
      { label: 'Configuración interna', value: 'Medio Puente (2 IGBT + 2 Diodos CAL4F)' },
      { label: 'Tensión nominal (Vces)', value: '1200 V' },
      { label: 'Corriente nominal (Ic)', value: '100 A (@80 °C)' },
      { label: 'Umbral Vge(th)', value: '5,0 – 6,5 V (típ. 5,8 V)' },
      { label: 'Vce(sat) / Vf diodo @100 A', value: '1,80 V / 2,20 V' },
    ],
    pins: PINS_HALF_BRIDGE_5,
    guide: 'Alimenta DC+/DC- con bus DC (ej. 540–800 V), excita GH y GL en PWM complementario con tiempo muerto y conecta la carga en OUT.',
  },
  igbt_cm100dy: {
    title: 'CM100DY-24A — Módulo Medio Puente Dual IGBTMOD (1200 V 100 A)',
    family: 'Módulo de Potencia Medio Puente A-Series (Mitsubishi Electric)',
    pkg: 'Dual IGBTMOD (Medio Puente aislado)',
    ratings: 'Vces = 1200 V · Ic = 100 A',
    summary: 'Módulo industrial medio puente de tracción y variadores VFD con 2 IGBTs y 2 diodos de rueda libre integrados en base aislada de 2500 Vrms.',
    principle: 'Topología medio puente para inversores trifásicos (3 módulos por inversor) y choppers de frenado con Vce(sat) 2,1 V típ. y Vec 2,2 V típ.',
    specs: [
      { label: 'Configuración interna', value: 'Medio Puente (2 IGBT + 2 Diodos rueda libre)' },
      { label: 'Tensión nominal (Vces)', value: '1200 V' },
      { label: 'Corriente nominal (Ic)', value: '100 A' },
      { label: 'Umbral Vge(th)', value: '5,0 – 7,0 V (típ. 6,0 V)' },
      { label: 'Vce(sat) / Vec diodo @100 A', value: '2,10 V / 2,20 V' },
    ],
    pins: PINS_HALF_BRIDGE_5,
    guide: 'Apto para etapas de tracción, VFD y convertidores DC-AC con cargas inductivas.',
  },
  nmos_irf3205: {
    title: 'IRF3205 — MOSFET Canal N 55 V 110 A 8 mΩ',
    family: 'HEXFET Power MOSFET (Infineon / IR)',
    pkg: 'TO-220AB',
    ratings: 'Vdss = 55 V · Id = 110 A · Rds(on) ≤ 8,0 mΩ',
    summary: 'MOSFET de potencia ultrabaja Rds(on) para inversores de batería 12/24 V, puentes H de motores DC y convertidores síncronos.',
    principle: 'Al superar Vgs(th) (2–4 V), el canal D↔S presenta 8 mΩ; en polarización inversa S→D conduce su diodo parásito de cuerpo.',
    specs: [
      { label: 'Tensión Vdss', value: '55 V' },
      { label: 'Corriente Id continua', value: '110 A (limitada por encapsulado 75 A)' },
      { label: 'Rds(on) máx. @10 V', value: '8,0 mΩ (0,008 Ω)' },
      { label: 'Umbral Vgs(th)', value: '2,0 – 4,0 V (típ. 3,0 V)' },
    ],
    pins: PINS_MOSFET_3P,
    guide: 'Excita Gate a 10–12 V respecto a Source para aprovechar los 8 mΩ reales.',
  },
  nmos_irfp250: {
    title: 'IRFP250N — MOSFET Canal N 200 V 30 A 75 mΩ',
    family: 'HEXFET Power MOSFET (Infineon)',
    pkg: 'TO-247AC',
    ratings: 'Vdss = 200 V · Id = 30 A · Rds(on) ≤ 75 mΩ',
    summary: 'MOSFET de potencia de 200 V ampliamente usado en amplificadores clase D/AB, fuentes conmutadas e inversores de 48–96 V.',
    principle: 'Canal N de 75 mΩ con diodo de cuerpo integrado para conmutación en puentes y cargas inductivas.',
    specs: [
      { label: 'Tensión Vdss', value: '200 V' },
      { label: 'Corriente Id', value: '30 A' },
      { label: 'Rds(on) máx. @10 V', value: '75 mΩ (0,075 Ω)' },
      { label: 'Umbral Vgs(th)', value: '2,0 – 4,0 V (típ. 3,0 V)' },
    ],
    pins: PINS_MOSFET_3P,
    guide: 'Ideal para bancos de prueba de 48–120 VDC.',
  },
  nmos_irfp460: {
    title: 'IRFP460 — MOSFET Canal N 500 V 20 A 0,27 Ω',
    family: 'Power MOSFET Alta Tensión (Vishay)',
    pkg: 'TO-247AD',
    ratings: 'Vdss = 500 V · Id = 20 A · Rds(on) ≤ 0,27 Ω',
    summary: 'MOSFET de 500 V robusto para fuentes off-line rectificadas de 120/230 VAC, balastos y PFC.',
    principle: 'Conmutación rápida de alta tensión con diodo parásito S→D integrado.',
    specs: [
      { label: 'Tensión Vdss', value: '500 V' },
      { label: 'Corriente Id', value: '20 A' },
      { label: 'Rds(on) máx. @10 V', value: '0,27 Ω' },
      { label: 'Umbral Vgs(th)', value: '2,0 – 4,0 V (típ. 3,0 V)' },
    ],
    pins: PINS_MOSFET_3P,
    guide: 'Apropiado para fuentes Flyback/Half-Bridge sobre bus rectificado de 310 VDC.',
  },
  nmos_stp55nf06: {
    title: 'STP55NF06 — MOSFET Canal N 60 V 50 A 18 mΩ',
    family: 'STripFET II Power MOSFET (STMicroelectronics)',
    pkg: 'TO-220',
    ratings: 'Vdss = 60 V · Id = 50 A · Rds(on) ≤ 18 mΩ',
    summary: 'MOSFET automotriz/industrial de 60 V 50 A para control de solenoides, motores DC y convertidores Buck/Boost.',
    principle: 'Baja carga de compuerta y Rds(on) de 18 mΩ con diodo de cuerpo integrado.',
    specs: [
      { label: 'Tensión Vdss', value: '60 V' },
      { label: 'Corriente Id', value: '50 A' },
      { label: 'Rds(on) máx. @10 V', value: '18 mΩ (0,018 Ω)' },
      { label: 'Umbral Vgs(th)', value: '2,0 – 4,0 V (típ. 3,0 V)' },
    ],
    pins: PINS_MOSFET_3P,
    guide: 'Muy útil con cargas inductivas de 12 V / 24 V.',
  },
  nmos_ao3400: {
    title: 'AO3400A — MOSFET Canal N SMD Nivel Lógico 30 V 5,7 A',
    family: 'Trench MOSFET Nivel Lógico (Alpha & Omega)',
    pkg: 'SOT-23',
    ratings: 'Vdss = 30 V · Id = 5,7 A · Rds(on) ≤ 32 mΩ (@4,5 V)',
    summary: 'MOSFET SMD de nivel lógico ideal para ser disparado directamente desde pines de 3,3 V o 5 V de Arduino/ESP32/STM32.',
    principle: 'Umbral Vgs(th) bajo (0,65–1,45 V) que permite conducción plena a 3,3 V y 5 V sin driver elevador.',
    specs: [
      { label: 'Tensión Vdss', value: '30 V' },
      { label: 'Corriente Id', value: '5,7 A' },
      { label: 'Rds(on)', value: '≤ 27 mΩ típ. (@10 V) / ≤ 32 mΩ (@4,5 V)' },
      { label: 'Umbral Vgs(th)', value: '0,65 – 1,45 V (típ. 1,05 V)' },
    ],
    pins: PINS_MOSFET_3P,
    guide: 'Conéctalo directo a un GPIO de 3,3 V / 5 V (con resistencia de puerta de 100 Ω) para conmutar tiras LED o relés.',
  },
  pmos_ao3401: {
    title: 'AO3401A — MOSFET Canal P SMD Nivel Lógico -30 V -4 A',
    family: 'Trench P-Channel MOSFET (Alpha & Omega)',
    pkg: 'SOT-23',
    ratings: 'Vdss = -30 V · Id = -4,0 A · Rds(on) ≤ 50 mΩ (@-10 V)',
    summary: 'MOSFET Canal P SMD de bajo umbral para conmutación high-side y protección contra inversión de polaridad en 3,3–24 V.',
    principle: 'Conduce cuando Gate es negativo respecto a Source (|Vgs| > 0,9 V), integrando diodo de cuerpo D→S.',
    specs: [
      { label: 'Tensión Vdss', value: '-30 V' },
      { label: 'Corriente Id', value: '-4,0 A' },
      { label: 'Rds(on)', value: '≤ 50 mΩ (@-10 V) / ≤ 65 mΩ (@-4,5 V)' },
      { label: 'Umbral Vgs(th)', value: '-0,5 a -1,3 V (típ. -0,9 V)' },
    ],
    pins: PINS_MOSFET_3P,
    guide: 'Úsalo en conmutación por lado alto (High-Side) controlado por MCU o divisor de puerta.',
  },
  diode_mur1560: {
    title: 'MUR1560 — Diodo Rectificador Ultrarrápido 600 V 15 A',
    family: 'Switchmode Ultrafast Power Rectifier (ON Semi)',
    pkg: 'TO-220AC (2 pines)',
    ratings: 'Vrrm = 600 V · If(av) = 15 A · trr ≤ 50 ns',
    summary: 'Diodo ultrarrápido de potencia para rueda libre de IGBTs discretos (como IRG4PC50U o IGW50N60T), PFC y rectificación secundaria SMPS.',
    principle: 'Caída directa típica Vf ≈ 1,2 V @ 15 A (1,5 V máx.) con tiempo de recuperación inversa menor a 50 ns.',
    specs: [
      { label: 'Tensión inversa repetitiva (Vrrm)', value: '600 V' },
      { label: 'Corriente directa media (If)', value: '15 A' },
      { label: 'Voltaje directo (Vf @ 15 A)', value: '1,20 V típ. / 1,50 V máx.' },
      { label: 'Recuperación inversa (trr)', value: '≤ 50 ns' },
    ],
    pins: [
      { pin: 'Pin 1 (A)', signal: 'Ánodo', measurable: 'Conduce hacia Cátodo cuando V_AK > 1,2 V' },
      { pin: 'Pin 2 (K)', signal: 'Cátodo (cápsula)', measurable: 'Conectado también a la pestaña metálica TO-220' },
    ],
    guide: 'Conéctalo en antiparalelo sobre cargas inductivas o en paralelo con IGBTs sin diodo interno.',
  },
};

export function getDatasheetForDefinition(def: ComponentDefinition): ComponentDatasheet {
  const exact = INDUSTRIAL_DATASHEETS[def.id];
  if (exact) return exact;

  const semiSeed = SEMICONDUCTOR_SEEDS[def.id];
  if (semiSeed) {
    return {
      defId: def.id,
      title: semiSeed.title,
      family: semiSeed.family,
      signalType: semiSeed.ratings,
      typicalCodes: `Prefijo ${def.refPrefix} (${def.library})`,
      connectorInfo: semiSeed.pkg,
      summary: semiSeed.summary,
      principle: semiSeed.principle,
      specs: semiSeed.specs,
      pins: semiSeed.pins,
      diagnostics: [
        'Comprueba los valores reales de Vgs(th)/Vge(th), Rds(on)/Vce(sat) y Vf en Propiedades o en el Osciloscopio.',
        'Verifica la polaridad del diodo antiparalelo o parásito en cargas inductivas para evitar picos destructivos.',
      ],
      safetyNotes:
        'Respete los límites de tensión máxima (Vces/Vdss) y añada resistencia limitadora de compuerta y tiempo muerto en medios puentes.',
      simuplantGuide: semiSeed.guide,
    };
  }

  // Coincidencia compartida para la familia de controladores industriales SP-*
  if (def.modelType === 'industrial_controller') {
    const base = INDUSTRIAL_DATASHEETS.ctrl_mobile_hyd;
    return {
      ...base,
      defId: def.id,
      title: `${def.name} — ${def.subcategory}`,
      summary: def.description,
    };
  }

  // Coincidencia compartida para la familia de PLCs modulares (PLC-300/400/1200/1500/ET200)
  if (def.modelType === 'plc_modular') {
    const base = INDUSTRIAL_DATASHEETS.plc_s7_400;
    return {
      ...base,
      defId: def.id,
      title: `${def.name} — ${def.subcategory}`,
      summary: def.description,
    };
  }

  // Hojas de datos generadas dinámicamente desde cada placa MCU real
  if (def.modelType === 'mcu_board') {
    const spec = getMcuBoardSpec(def.id);
    if (spec) {
      return {
        defId: def.id,
        title: `${spec.name} (${spec.chip})`,
        family: `Microcontroladores y Placas Dev — ${spec.subcategory}`,
        signalType: `Lógica CMOS ${spec.vLogic} V · ADC ${spec.adcBits}-bit · PWM / DAC`,
        typicalCodes: `U1, MCU (${spec.chip})`,
        connectorInfo: spec.pkg,
        summary: spec.description,
        principle:
          `Microcontrolador ${spec.chip} a ${spec.clockLabel} modelado eléctricamente en el motor MNA: cada pin GPIO actúa como driver push-pull de 25 Ω (${spec.vLogic} V / 0 V), entrada de alta impedancia (1 MΩ) o INPUT_PULLUP (30 kΩ a ${spec.vLogic} V), PWM hardware real y ADC de ${spec.adcBits} bits.`,
        specs: [
          { label: 'Microcontrolador / SoC', value: spec.chip },
          { label: 'Frecuencia de reloj', value: spec.clockLabel },
          { label: 'Tensión lógica', value: `${spec.vLogic} VDC (mín. ${spec.vMinSupply} V)` },
          { label: 'Resolución ADC', value: `${spec.adcBits} bits (0..${spec.adcBits === 12 ? 4095 : 1023})` },
          { label: 'LED integrado (LED_BUILTIN)', value: spec.ledPin },
        ],
        pins: spec.pins.map((p) => ({
          pin: p.name,
          signal: p.caps.join(', ').toUpperCase(),
          measurable: p.caps.includes('power')
            ? `+${spec.vLogic} V regulados`
            : p.caps.includes('ground')
              ? '0 VDC'
              : `0..${spec.vLogic} V${p.caps.includes('analog') ? ' (ADC)' : ''}${p.caps.includes('pwm') ? ' (PWM)' : ''}${p.caps.includes('dac') ? ' (DAC)' : ''}`,
        })),
        diagnostics: [
          `Conecta siempre ${spec.pins[1]?.name ?? 'GND'} a la referencia de tierra (GND) del circuito externo.`,
          `Las entradas analógicas leen de 0 V a ${spec.vLogic} V; tensiones superiores se saturan al valor máximo del ADC.`,
          'Haz clic derecho sobre el componente → "Programar MCU (IDE / Monitor Serie)..." para editar el código C/C++ o abrir el Monitor Serie.',
        ],
        safetyNotes:
          `Respete el nivel lógico de ${spec.vLogic} VDC en los pines GPIO y conecte resistencias limitadoras en serie con LEDs (220–470 Ω).`,
        simuplantGuide:
          'Activa "Alimentación USB interna" en Propiedades o alimenta el pin de potencia con una fuente externa, edita el código Arduino y observa los pines y Serial en vivo.',
      };
    }
  }

  // Fallback estructurado para cualquier otro componente del catálogo CircuitMay
  return {
    defId: def.id,
    title: `${def.name} — ${def.subcategory}`,
    family: def.category,
    signalType: `Modelo ${def.modelType}`,
    typicalCodes: `Prefijo ${def.refPrefix} (IEC ${def.iec81346Prefix})`,
    connectorInfo: def.packageName ?? 'Estándar de esquema eléctrico',
    summary: def.description,
    principle:
      'Componente modelado en el motor nodal MNA de CircuitMay respetando leyes de Kirchhoff, polaridad y parámetros editables por el usuario.',
    specs: def.params.map((p) => ({
      label: p.label,
      value: `${p.defaultValue}${p.unit ? ` ${p.unit}` : ''}`,
    })),
    pins: def.pins.map((p) => ({
      pin: `${p.id} (${p.name})`,
      signal: `Terminal tipo ${p.type}`,
      measurable: `Posición rejilla (${p.x}, ${p.y})`,
    })),
    diagnostics: [
      'Haga doble clic sobre el componente en el esquema para inspeccionar o modificar sus parámetros nominales.',
      'Active "Valores flotantes" en el menú Ver o coloque sondas y un osciloscopio para verificar tensión, corriente y potencia.',
    ],
    safetyNotes: 'Verifique siempre la referencia de tierra (GND) en el circuito antes de iniciar la simulación.',
    simuplantGuide: 'Añada este dispositivo a DEVICES y conéctelo al esquema mediante la herramienta de cable ortogonal.',
  };
}

export function datasheetToMarkdown(ds: ComponentDatasheet): string {
  const lines: string[] = [
    `# ${ds.title}`,
    `- **Familia**: ${ds.family}`,
    `- **Señal**: ${ds.signalType}`,
    `- **Códigos típicos en plano**: ${ds.typicalCodes}`,
    `- **Conector / Encapsulado**: ${ds.connectorInfo}`,
    '',
    '## Descripción y Principio de Operación',
    ds.summary,
    '',
    ds.principle,
    '',
    '## Especificaciones Técnicas',
    '| Parámetro | Valor |',
    '|---|---|',
    ...ds.specs.map((s) => `| ${s.label} | ${s.value} |`),
    '',
    '## Asignación de Pines (Agujas y Colores)',
    '| Pin / Aguja | Color | Función | Valor Medible |',
    '|---|---|---|---|',
    ...ds.pins.map((p) => `| ${p.pin} | ${p.wireColor ?? '—'} | ${p.signal} | ${p.measurable} |`),
  ];

  if (ds.curve && ds.curve.length > 0) {
    lines.push(
      '',
      '## Curva de Calibración',
      '| Magnitud Física | Señal Eléctrica | Nota |',
      '|---|---|---|',
      ...ds.curve.map((c) => `| ${c.physical} | ${c.electrical} | ${c.note ?? '—'} |`)
    );
  }

  lines.push(
    '',
    '## Diagnóstico Eléctrico y Fallas',
    ...ds.diagnostics.map((d) => `- ${d}`)
  );

  if (ds.faultThresholds && ds.faultThresholds.length > 0) {
    lines.push('', '### Umbrales de Falla', ...ds.faultThresholds.map((f) => `- ${f}`));
  }

  lines.push(
    '',
    '## Seguridad',
    ds.safetyNotes,
    '',
    '## Prueba en CircuitMay',
    ds.simuplantGuide
  );

  return lines.join('\n');
}
