/**
 * Aplicación principal CircuitMay (Etapa 1).
 * Integra el layout de Proteus ISIS con el motor interactivo y osciloscopios de Falstad.
 */

import React, { useEffect, useRef } from 'react';
import { Minimize2, PanelLeftOpen, PanelRightOpen, Pause, Play } from 'lucide-react';
import { useAppStore } from './editor/store';
import { useSimulationWorker } from './engine/useSimulationWorker';
import { getDefinitionById } from './library/registry';
import { plcBridgeManager } from './plc/bridgeClient';
import { LeftDock } from './ui/LeftDock';
import { McuIdeDialog } from './ui/McuIdeDialog';
import { MenuBar } from './ui/MenuBar';
import { ModeSelector } from './ui/ModeSelector';
import { PickDevicesDialog } from './ui/PickDevicesDialog';
import { PlcIdeDialog } from './ui/PlcIdeDialog';
import { PropertiesDialog } from './ui/PropertiesDialog';
import { DatasheetDialog } from './ui/DatasheetDialog';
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

  useEffect(() => {
    plcBridgeManager.setSimController(simCtrl);
  }, [simCtrl]);

  // Evita que Chrome/navegador escale toda la página web con Ctrl+rueda o gesto pinch;
  // mantiene intacto el scroll normal sin Ctrl en listas, paneles y modales.
  useEffect(() => {
    const onGlobalWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    };
    const onGesture = (e: Event) => {
      e.preventDefault();
    };
    window.addEventListener('wheel', onGlobalWheel, { passive: false });
    window.addEventListener('gesturestart', onGesture, { passive: false });
    window.addEventListener('gesturechange', onGesture, { passive: false });
    window.addEventListener('gestureend', onGesture, { passive: false });
    return () => {
      window.removeEventListener('wheel', onGlobalWheel);
      window.removeEventListener('gesturestart', onGesture);
      window.removeEventListener('gesturechange', onGesture);
      window.removeEventListener('gestureend', onGesture);
    };
  }, []);

  // Empujar entradas eléctricas reales hacia cualquier PLC conectado al puente Online
  // (suscripción imperativa para NO re-renderizar App a 33 fps)
  useEffect(() => {
    return useAppStore.subscribe((state, prev) => {
      if (state.frame === prev.frame || !state.frame || !state.running) return;
      const activeSheet = state.getActiveSheet();
      for (const comp of activeSheet.components) {
        const def = getDefinitionById(comp.definitionId);
        if (def?.modelType !== 'plc_modular') continue;
        if (!plcBridgeManager.getInfo(comp.id).connected) continue;
        const vs = state.frame.visualStates[comp.id];
        if (typeof vs?.memSnapshotJson !== 'string') continue;
        try {
          const mem = JSON.parse(vs.memSnapshotJson) as {
            I?: Record<string, boolean>;
            IW?: Record<string, number>;
          };
          plcBridgeManager.pushInputs(comp.id, mem.I ?? {}, mem.IW ?? {});
        } catch {
          // ignore
        }
      }
    });
  }, []);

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
      {!presentationMode && <PlcIdeDialog simCtrl={simCtrl} />}
      {!presentationMode && <McuIdeDialog simCtrl={simCtrl} />}
      {!presentationMode && <DatasheetDialog />}
    </div>
  );
};

export default App;
