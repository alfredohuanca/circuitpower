/**
 * Aplicación principal SimuPlant (Etapa 1).
 * Integra el layout de Proteus ISIS con el motor interactivo y osciloscopios de Falstad.
 */

import React, { useRef } from 'react';
import { useAppStore } from './editor/store';
import { useSimulationWorker } from './engine/useSimulationWorker';
import { LeftDock } from './ui/LeftDock';
import { MenuBar } from './ui/MenuBar';
import { ModeSelector } from './ui/ModeSelector';
import { PickDevicesDialog } from './ui/PickDevicesDialog';
import { PropertiesDialog } from './ui/PropertiesDialog';
import { RightSimPanel } from './ui/RightSimPanel';
import { SchematicCanvas } from './ui/SchematicCanvas';
import { ScopeDock } from './ui/ScopeDock';

export const App: React.FC = () => {
  const simCtrl = useSimulationWorker();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const setViewport = useAppStore((s) => s.setViewport);
  const title = useAppStore((s) => s.project.metadata.title);

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.replace(/\s+/g, '_').toLowerCase()}.png`;
    a.click();
  };

  const handleZoomFit = () => {
    setViewport({ offsetX: 80, offsetY: 50, zoom: 1.15 });
  };

  return (
    <div className="app-shell">
      <MenuBar simCtrl={simCtrl} onExportPng={handleExportPng} onZoomFit={handleZoomFit} />

      <div className="workspace-main">
        <ModeSelector />
        <LeftDock />

        <div className="center-column">
          <SchematicCanvas simCtrl={simCtrl} canvasRef={canvasRef} />
          <ScopeDock />
        </div>

        <RightSimPanel simCtrl={simCtrl} />
      </div>

      <PickDevicesDialog />
      <PropertiesDialog />
    </div>
  );
};

export default App;
