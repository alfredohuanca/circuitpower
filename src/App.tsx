/**
 * Aplicación principal SimuPlant (Etapa 1).
 * Integra el layout de Proteus ISIS con el motor interactivo y osciloscopios de Falstad.
 */

import React, { useRef } from 'react';
import { Minimize2, PanelLeftOpen, PanelRightOpen, Pause, Play } from 'lucide-react';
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
  const showLeftPanel = useAppStore((s) => s.showLeftPanel);
  const showRightPanel = useAppStore((s) => s.showRightPanel);
  const presentationMode = useAppStore((s) => s.presentationMode);
  const toggleLeftPanel = useAppStore((s) => s.toggleLeftPanel);
  const toggleRightPanel = useAppStore((s) => s.toggleRightPanel);
  const setPresentationMode = useAppStore((s) => s.setPresentationMode);
  const running = useAppStore((s) => s.running);
  const setRunning = useAppStore((s) => s.setRunning);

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
    <div className={`app-shell ${presentationMode ? 'presentation-mode' : ''}`}>
      {!presentationMode && (
        <MenuBar simCtrl={simCtrl} onExportPng={handleExportPng} onZoomFit={handleZoomFit} />
      )}

      <div className="workspace-main">
        {!presentationMode && <ModeSelector />}
        {!presentationMode &&
          (showLeftPanel ? (
            <LeftDock />
          ) : (
            <button
              className="panel-restore-tab left"
              onClick={toggleLeftPanel}
              title="Mostrar panel izquierdo"
              aria-label="Mostrar panel izquierdo"
            >
              <PanelLeftOpen size={15} />
            </button>
          ))}

        <div className="center-column">
          <SchematicCanvas simCtrl={simCtrl} canvasRef={canvasRef} />
          {!presentationMode && <ScopeDock />}
        </div>

        {!presentationMode &&
          (showRightPanel ? (
            <RightSimPanel simCtrl={simCtrl} />
          ) : (
            <button
              className="panel-restore-tab right"
              onClick={toggleRightPanel}
              title="Mostrar panel derecho"
              aria-label="Mostrar panel derecho"
            >
              <PanelRightOpen size={15} />
            </button>
          ))}
      </div>

      {presentationMode && (
        <div className="presentation-hud" aria-label="Controles de presentación">
          <button
            className="pres-hud-btn"
            onClick={() => setRunning(!running)}
            title={running ? 'Pausar simulación' : 'Reanudar simulación'}
          >
            {running ? <Pause size={14} /> : <Play size={14} />}
          </button>
          <button
            className="pres-hud-btn exit"
            onClick={() => setPresentationMode(false)}
            title="Salir del modo presentación (Esc o F9)"
          >
            <Minimize2 size={14} />
            <span>Salir (Esc)</span>
          </button>
        </div>
      )}

      {!presentationMode && <PickDevicesDialog />}
      {!presentationMode && <PropertiesDialog />}
    </div>
  );
};

export default App;
