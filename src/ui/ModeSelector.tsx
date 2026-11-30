/**
 * Barra de Modos vertical izquierda estilo Proteus ISIS (Mode Selector).
 */

import React from 'react';
import {
  Activity,
  Circle,
  Cpu,
  Dot,
  Gauge,
  GitCommitHorizontal,
  Minus,
  MousePointer2,
  Plug,
  Square,
  Tag,
  Type,
  Waves,
  Zap,
} from 'lucide-react';
import type { EditorMode } from '../core/types';
import { useAppStore } from '../editor/store';

interface ModeItem {
  mode: EditorMode;
  label: string;
  icon: React.ReactNode;
  quickDevice?: string;
}

const MODES: ModeItem[] = [
  { mode: 'select', label: 'Selección (Esc)', icon: <MousePointer2 size={16} /> },
  { mode: 'component', label: 'Modo Componente', icon: <Cpu size={16} /> },
  { mode: 'wire', label: 'Cable ortogonal (W)', icon: <Minus size={16} /> },
  { mode: 'junction', label: 'Punto de unión (J)', icon: <Dot size={18} /> },
  { mode: 'netLabel', label: 'Etiqueta de red (L)', icon: <Tag size={15} /> },
  { mode: 'text', label: 'Texto (T)', icon: <Type size={15} /> },
  { mode: 'bus', label: 'Bus', icon: <GitCommitHorizontal size={16} /> },
  { mode: 'terminal', label: 'Terminales (GND/VCC)', icon: <Plug size={15} />, quickDevice: 'gnd' },
  { mode: 'generator', label: 'Generadores (DC/AC/PWM)', icon: <Waves size={15} />, quickDevice: 'vsrc_ac' },
  { mode: 'probeV', label: 'Sonda de voltaje', icon: <Zap size={15} />, quickDevice: 'probe_voltage' },
  { mode: 'probeI', label: 'Sonda de corriente', icon: <Activity size={15} />, quickDevice: 'probe_current' },
  { mode: 'instrument', label: 'Instrumentos virtuales', icon: <Gauge size={15} />, quickDevice: 'inst_voltmeter' },
  { mode: 'shapeLine', label: 'Línea 2D', icon: <Minus size={15} style={{ transform: 'rotate(-45deg)' }} /> },
  { mode: 'shapeBox', label: 'Caja 2D', icon: <Square size={14} /> },
  { mode: 'shapeCircle', label: 'Círculo 2D', icon: <Circle size={14} /> },
];

export const ModeSelector: React.FC = () => {
  const mode = useAppStore((s) => s.mode);
  const setMode = useAppStore((s) => s.setMode);
  const setSelectedDeviceId = useAppStore((s) => s.setSelectedDeviceId);

  return (
    <div className="mode-selector" aria-label="Barra de modos">
      {MODES.map((item) => (
        <button
          key={item.mode}
          className={`mode-btn ${mode === item.mode ? 'active' : ''}`}
          title={item.label}
          onClick={() => {
            if (item.quickDevice) {
              setSelectedDeviceId(item.quickDevice);
            } else {
              setMode(item.mode);
            }
          }}
        >
          {item.icon}
        </button>
      ))}
    </div>
  );
};
