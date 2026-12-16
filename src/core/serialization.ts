/**
 * Serialización versionada (.circuitmay.json), autoguardado en IndexedDB y exportación SPICE/SVG.
 */

import { extractNetlist } from './netlist';
import type { ComponentDefinition, Project, Sheet } from './types';

export const PROJECT_SCHEMA_VERSION = '1.0.0';

export function createEmptyProject(title = 'Nuevo Proyecto'): Project {
  const sheetId = 'sheet-1';
  return {
    version: PROJECT_SCHEMA_VERSION,
    metadata: {
      title,
      author: 'Usuario CircuitMay',
      date: new Date().toISOString().slice(0, 10),
      revision: '1.0',
    },
    settings: {
      standard: 'IEC',
      theme: 'dark',
      designationFormat: 'classic',
      sheetSize: 'A4',
      showGrid: true,
      showTitleBlock: true,
      showFloatingValues: false,
      gridSpacingPx: 20,
    },
    devicesPalette: [
      'res_generic',
      'cap_ceramic',
      'ind_generic',
      'vsrc_dc',
      'vsrc_ac',
      'gnd',
      'diode_1n4148',
      'led_red',
      'nmos_irf540',
      'igbt_irg4pc50',
      'sw_spst',
    ],
    sheets: [
      {
        id: sheetId,
        name: 'Hoja 1',
        number: 1,
        components: [],
        wires: [],
        junctions: [],
        netLabels: [],
        texts: [],
        shapes: [],
      },
    ],
    activeSheetId: sheetId,
    scopes: [],
  };
}

export function serializeProject(project: Project): string {
  return JSON.stringify(
    {
      ...project,
      version: PROJECT_SCHEMA_VERSION,
    },
    null,
    2
  );
}

export function deserializeProject(json: string): Project {
  const parsed = JSON.parse(json) as Partial<Project>;
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.sheets) || parsed.sheets.length === 0) {
    throw new Error('Archivo .circuitmay.json inválido o corrupto.');
  }
  const base = createEmptyProject();
  return {
    version: parsed.version ?? PROJECT_SCHEMA_VERSION,
    metadata: { ...base.metadata, ...(parsed.metadata ?? {}) },
    settings: { ...base.settings, ...(parsed.settings ?? {}) },
    devicesPalette: Array.isArray(parsed.devicesPalette) ? parsed.devicesPalette : base.devicesPalette,
    sheets: parsed.sheets.map((s, idx) => ({
      id: s.id ?? `sheet-${idx + 1}`,
      name: s.name ?? `Hoja ${idx + 1}`,
      number: s.number ?? idx + 1,
      components: Array.isArray(s.components) ? s.components : [],
      wires: Array.isArray(s.wires) ? s.wires : [],
      junctions: Array.isArray(s.junctions) ? s.junctions : [],
      netLabels: Array.isArray(s.netLabels) ? s.netLabels : [],
      texts: Array.isArray(s.texts) ? s.texts : [],
      shapes: Array.isArray(s.shapes) ? s.shapes : [],
    })),
    activeSheetId: parsed.activeSheetId ?? parsed.sheets[0].id ?? 'sheet-1',
    scopes: Array.isArray(parsed.scopes) ? parsed.scopes : [],
  };
}

/**
 * Exportación básica a netlist SPICE (.cir).
 */
export function exportToSpiceNetlist(
  project: Project,
  sheet: Sheet,
  getDef: (defId: string) => ComponentDefinition | undefined
): string {
  const netlist = extractNetlist(sheet, getDef);
  const lines: string[] = [
    `* CircuitMay Netlist SPICE — ${project.metadata.title}`,
    `* Fecha: ${project.metadata.date} | Hoja: ${sheet.name}`,
    '',
  ];

  for (const comp of sheet.components) {
    const def = getDef(comp.definitionId);
    if (!def) continue;
    const nodes = netlist.componentPinNodes[comp.id] ?? [];
    const nStr = nodes.map((n) => (n === 0 ? '0' : `N${n}`)).join(' ');

    switch (def.modelType) {
      case 'resistor':
        lines.push(`${comp.refDes} ${nStr} ${comp.params.resistance ?? 1000}`);
        break;
      case 'capacitor':
        lines.push(`${comp.refDes} ${nStr} ${comp.params.capacitance ?? 1e-6}`);
        break;
      case 'inductor':
        lines.push(`${comp.refDes} ${nStr} ${comp.params.inductance ?? 1e-3}`);
        break;
      case 'vsource_dc':
        lines.push(`${comp.refDes} ${nStr} DC ${comp.params.voltage ?? 5}`);
        break;
      case 'vsource_ac':
        lines.push(
          `${comp.refDes} ${nStr} SIN(${comp.params.offset ?? 0} ${comp.params.amplitude ?? 5} ${comp.params.frequency ?? 60})`
        );
        break;
      case 'isource_dc':
        lines.push(`${comp.refDes} ${nStr} DC ${comp.params.current ?? 0.01}`);
        break;
      case 'diode':
      case 'zener':
      case 'led':
        lines.push(`${comp.refDes} ${nStr} D_${def.id.toUpperCase()}`);
        break;
      case 'bjt_npn':
      case 'bjt_pnp':
        lines.push(`${comp.refDes} ${nStr} Q_${def.id.toUpperCase()}`);
        break;
      case 'mosfet_n':
      case 'mosfet_p':
        lines.push(`${comp.refDes} ${nStr} M_${def.id.toUpperCase()}`);
        break;
      case 'ground':
      case 'vcc':
      case 'terminal':
        break;
      default:
        lines.push(`* ${comp.refDes} (${def.name}) nodos: ${nStr}`);
        break;
    }
  }

  lines.push('', '.tran 10u 10m', '.end');
  return lines.join('\n');
}

// --- Autoguardado en IndexedDB (100% navegador, degradación elegante en Node/tests) ---

const IDB_NAME = 'CircuitMayDB';
const IDB_STORE = 'autosave';
const IDB_KEY = 'currentProject';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no disponible'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveProjectToIndexedDB(project: Project): Promise<void> {
  try {
    const db = await openDB();
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(serializeProject(project), IDB_KEY);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignorar silenciosamente si IndexedDB no está disponible
  }
}

export async function loadProjectFromIndexedDB(): Promise<Project | null> {
  try {
    const db = await openDB();
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
    const json = await new Promise<string | undefined>((resolve, reject) => {
      req.onsuccess = () => resolve(req.result as string | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (!json) return null;
    return deserializeProject(json);
  } catch {
    return null;
  }
}
