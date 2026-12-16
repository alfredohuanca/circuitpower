/**
 * Zona inferior de Osciloscopios estilo Falstad:
 * - Hasta 4 vistas apilables/horizontales redimensionables
 * - Trazas de voltaje (verde) y corriente (amarillo), modo XY, escala automática/manual
 * - Al pasar el mouse sobre un scope, se resalta el componente correspondiente en el esquema
 * - Menú de opciones y exportación a CSV
 */

import React, { useEffect, useRef, useState } from 'react';
import { Download, X } from 'lucide-react';
import type { ScopeConfig, ScopeSample } from '../core/types';
import { useAppStore } from '../editor/store';
import { exportScopeSamplesToCSV, renderScopeCanvas } from '../render/scopeRenderer';

const EMPTY_SAMPLES: ScopeSample[] = [];

function SingleScopeView({ scope }: { scope: ScopeConfig }) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ w: 380, h: 118 });
  const samples = useAppStore((s) => s.scopeBuffers[scope.componentId] ?? EMPTY_SAMPLES);
  const setHovered = useAppStore((s) => s.setHoveredScopeComponentId);
  const removeScope = useAppStore((s) => s.removeScope);
  const updateScope = useAppStore((s) => s.updateScope);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const sync = (w: number, h: number) => {
      const nw = Math.max(120, Math.round(w));
      const nh = Math.max(60, Math.round(h));
      setSize((prev) => (prev.w === nw && prev.h === nh ? prev : { w: nw, h: nh }));
    };
    sync(el.clientWidth, el.clientHeight);
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        sync(entry.contentRect.width, entry.contentRect.height);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const backingW = Math.round(size.w * dpr);
    const backingH = Math.round(size.h * dpr);
    if (canvas.width !== backingW || canvas.height !== backingH) {
      canvas.width = backingW;
      canvas.height = backingH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderScopeCanvas(ctx, size.w, size.h, scope, samples);
  }, [scope, samples, size]);

  const handleExportCSV = () => {
    const csv = exportScopeSamplesToCSV(scope.title, samples);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${scope.title.replace(/\s+/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="scope-card"
      onMouseEnter={() => setHovered(scope.componentId)}
      onMouseLeave={() => setHovered(null)}
    >
      <div className="scope-header">
        <span className="scope-title">{scope.title}</span>
        <div className="scope-actions">
          <button
            className={`scope-pill ${scope.showVoltage ? 'v-on' : ''}`}
            onClick={() => updateScope(scope.id, { showVoltage: !scope.showVoltage })}
            title="Mostrar/ocultar Voltaje (verde)"
          >
            V
          </button>
          <button
            className={`scope-pill ${scope.showCurrent ? 'i-on' : ''}`}
            onClick={() => updateScope(scope.id, { showCurrent: !scope.showCurrent })}
            title="Mostrar/ocultar Corriente (amarillo)"
          >
            I
          </button>
          <button
            className={`scope-pill ${scope.xyMode ? 'xy-on' : ''}`}
            onClick={() => updateScope(scope.id, { xyMode: !scope.xyMode })}
            title="Modo XY (V vs I)"
          >
            XY
          </button>
          <button
            className={`scope-pill ${scope.autoScale ? 'auto-on' : ''}`}
            onClick={() => updateScope(scope.id, { autoScale: !scope.autoScale })}
            title="Escala automática"
          >
            Auto
          </button>
          <button className="scope-icon-btn" onClick={handleExportCSV} title="Exportar CSV">
            <Download size={12} />
          </button>
          <button
            className="scope-icon-btn"
            onClick={() => removeScope(scope.id)}
            title="Cerrar osciloscopio"
          >
            <X size={12} />
          </button>
        </div>
      </div>
      <div className="scope-canvas-wrap" ref={wrapRef}>
        <canvas ref={canvasRef} className="scope-canvas" />
      </div>
    </div>
  );
}

export const ScopeDock: React.FC = () => {
  const scopes = useAppStore((s) => s.project.scopes);
  const [heightPx, setHeightPx] = useState(158);
  const resizing = useRef(false);
  const startY = useRef(0);
  const startH = useRef(158);

  if (scopes.length === 0) {
    return (
      <div className="scope-dock empty">
        <span>
          Osciloscopios (0/4) — Haz clic derecho en cualquier componente del esquema →{' '}
          <strong>"Ver en Scope"</strong> para añadir trazas de voltaje y corriente.
        </span>
      </div>
    );
  }

  return (
    <div
      className="scope-dock"
      style={{ height: heightPx }}
      onMouseMove={(e) => {
        if (!resizing.current) return;
        const delta = startY.current - e.clientY;
        setHeightPx(Math.max(120, Math.min(340, startH.current + delta)));
      }}
      onMouseUp={() => {
        resizing.current = false;
      }}
    >
      <div
        className="scope-resize-handle"
        onMouseDown={(e) => {
          resizing.current = true;
          startY.current = e.clientY;
          startH.current = heightPx;
        }}
        title="Arrastrar para redimensionar osciloscopios"
      />
      <div className="scope-grid">
        {scopes.map((sc) => (
          <SingleScopeView key={sc.id} scope={sc} />
        ))}
      </div>
    </div>
  );
};
