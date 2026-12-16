/**
 * Verificación de Reglas Eléctricas (ERC básico).
 * Detecta pines sin conectar, redes de un solo pin, falta de tierra, referencias duplicadas,
 * valores faltantes y conflictos de fuentes de voltaje.
 */

import { getComponentPinPositions } from './geometry';
import { extractNetlist } from './netlist';
import type { ComponentDefinition, ERCMessage, Sheet } from './types';

export function runERC(
  sheet: Sheet,
  getDef: (defId: string) => ComponentDefinition | undefined
): ERCMessage[] {
  const messages: ERCMessage[] = [];
  if (sheet.components.length === 0) return messages;

  const netlist = extractNetlist(sheet, getDef);
  let msgIdx = 1;

  // 1. Falta de tierra
  if (!netlist.hasGround) {
    messages.push({
      id: `erc-${msgIdx++}`,
      severity: 'error',
      message: 'Falta referencia a tierra (GND) en la hoja.',
    });
  }

  // 2. Referencias duplicadas
  const refCounts = new Map<string, string[]>();
  for (const comp of sheet.components) {
    const def = getDef(comp.definitionId);
    if (!def || def.modelType === 'ground' || def.modelType === 'vcc' || def.modelType === 'terminal') {
      continue;
    }
    const list = refCounts.get(comp.refDes) ?? [];
    list.push(comp.id);
    refCounts.set(comp.refDes, list);
  }
  for (const [refDes, ids] of refCounts.entries()) {
    if (ids.length > 1) {
      const comp = sheet.components.find((c) => c.id === ids[0]);
      messages.push({
        id: `erc-${msgIdx++}`,
        severity: 'warning',
        message: `Referencia duplicada "${refDes}" (${ids.length} componentes).`,
        componentId: comp?.id,
        x: comp?.x,
        y: comp?.y,
      });
    }
  }

  // 3. Pines sin conectar / redes con un solo pin & valores inválidos
  const vSourcePairs = new Map<string, string>();
  for (const comp of sheet.components) {
    const def = getDef(comp.definitionId);
    if (!def) continue;
    if (def.stage && def.stage > 1) {
      messages.push({
        id: `erc-${msgIdx++}`,
        severity: 'warning',
        message: `${comp.refDes} (${def.name}) pertenece a la Etapa ${def.stage} y no se simula en Etapa 1.`,
        componentId: comp.id,
        x: comp.x,
        y: comp.y,
      });
      continue;
    }

    const nodes = netlist.componentPinNodes[comp.id] ?? [];
    const pinPositions = getComponentPinPositions(comp, def);

    for (let i = 0; i < nodes.length; i++) {
      // En controladores industriales multipropósito solo V+ (0) y GND (1) son obligatorios; las E/S son opcionales
      if (def.modelType === 'industrial_controller' && i > 1) continue;
      // En osciloscopio (CH B opcional) y analizador lógico (D0..D3 opcionales) permitir canales libres
      if (def.modelType === 'oscilloscope' && i === 1) continue;
      if (def.modelType === 'logic_analyzer' && i > 0) continue;
      const n = nodes[i];
      if (n !== 0 && (netlist.nodePinCounts[n] ?? 0) <= 1) {
        // Sondas y terminales pueden ser de 1 pin si están conectadas a un cable,
        // pero si solo hay 1 pin en la red entera, el pin está flotante
        messages.push({
          id: `erc-${msgIdx++}`,
          severity: 'warning',
          message: `Pin "${def.pins[i]?.name ?? i + 1}" de ${comp.refDes} sin conectar (red con un solo pin).`,
          componentId: comp.id,
          x: pinPositions[i]?.x ?? comp.x,
          y: pinPositions[i]?.y ?? comp.y,
        });
      }
    }

    // Valores numéricos obligatorios faltantes o <= 0 en pasivos críticos
    for (const param of def.params) {
      if (param.type === 'number') {
        const val = Number(comp.params[param.key] ?? param.defaultValue);
        if (!Number.isFinite(val)) {
          messages.push({
            id: `erc-${msgIdx++}`,
            severity: 'error',
            message: `Valor inválido en parámetro "${param.label}" de ${comp.refDes}.`,
            componentId: comp.id,
            x: comp.x,
            y: comp.y,
          });
        } else if (
          (param.key === 'resistance' || param.key === 'capacitance' || param.key === 'inductance') &&
          val <= 0
        ) {
          messages.push({
            id: `erc-${msgIdx++}`,
            severity: 'error',
            message: `El parámetro "${param.label}" de ${comp.refDes} debe ser mayor que 0.`,
            componentId: comp.id,
            x: comp.x,
            y: comp.y,
          });
        }
      }
    }

    // Conflictos de fuentes de voltaje en paralelo
    if (
      def.modelType === 'vsource_dc' ||
      def.modelType === 'vsource_ac' ||
      def.modelType === 'vsource_pwm'
    ) {
      if (nodes.length >= 2) {
        if (nodes[0] === nodes[1]) {
          messages.push({
            id: `erc-${msgIdx++}`,
            severity: 'error',
            message: `Cortocircuito directo en la fuente de voltaje ${comp.refDes}.`,
            componentId: comp.id,
            x: comp.x,
            y: comp.y,
          });
        } else {
          const pairKey = `${Math.min(nodes[0], nodes[1])}-${Math.max(nodes[0], nodes[1])}`;
          const prevRef = vSourcePairs.get(pairKey);
          if (prevRef) {
            messages.push({
              id: `erc-${msgIdx++}`,
              severity: 'error',
              message: `Conflicto de fuentes de voltaje en paralelo: ${prevRef} y ${comp.refDes} (lazo sin resistencia).`,
              componentId: comp.id,
              x: comp.x,
              y: comp.y,
            });
          } else {
            vSourcePairs.set(pairKey, comp.refDes);
          }
        }
      }
    }
  }

  return messages;
}
