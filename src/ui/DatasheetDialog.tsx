/**
 * Visor de Hoja de Datos / Manual Técnico del Componente dentro de CircuitMay.
 * Se abre desde PickDevicesDialog, PropertiesDialog o el menú contextual del esquema.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Check, Copy, ShieldAlert, X } from 'lucide-react';
import type { ComponentDefinition } from '../core/types';
import { useAppStore } from '../editor/store';
import { datasheetToMarkdown, getDatasheetForDefinition } from '../library/datasheets';
import { buildDefaultParams, getDefinitionById } from '../library/registry';
import { getMcuBoardSpec } from '../mcu/boards';
import { drawComponentSymbol } from '../symbols/drawSymbol';

function DatasheetSymbolPreview({ def }: { def: ComponentDefinition }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const standard = useAppStore((s) => s.project.settings.standard);
  const theme = useAppStore((s) => s.project.settings.theme);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const w = 180;
    const h = 130;
    const bw = Math.round(w * dpr);
    const bh = Math.round(h * dpr);
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = theme === 'dark' ? '#0b0f14' : '#f8fafc';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w / 2, h / 2);
    const scale =
      def.symbolId === 'mcu_board'
        ? (() => {
            const spec = getMcuBoardSpec(def.id);
            return spec
              ? Math.min(15, Math.floor(w / (spec.boxHalfW * 2.9)), Math.floor(h / (spec.boxHalfH * 2.5)))
              : 7.5;
          })()
        : def.symbolId === 'plc_modular'
          ? 7.2
          : def.symbolId === 'industrial_controller'
            ? 10
            : def.symbolId === 'rocker_switch'
              ? 14
              : def.pins.length > 6
                ? 14
                : 21;
    drawComponentSymbol(ctx, def, {
      standard,
      strokeColor: theme === 'dark' ? '#38bdf8' : '#0f172a',
      params: buildDefaultParams(def),
      unitPx: scale,
    });
    ctx.restore();
  }, [def, standard, theme]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: 180, height: 130 }}
      className="preview-canvas ds-preview-canvas"
    />
  );
}

export const DatasheetDialog: React.FC = () => {
  const defId = useAppStore((s) => s.datasheetDefId);
  const setDatasheetDefId = useAppStore((s) => s.setDatasheetDefId);
  const [copied, setCopied] = useState(false);

  const def = defId ? getDefinitionById(defId) : undefined;
  const ds = useMemo(() => (def ? getDatasheetForDefinition(def) : null), [def]);

  useEffect(() => {
    if (!defId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDatasheetDefId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [defId, setDatasheetDefId]);

  if (!def || !ds) return null;

  const handleCopyMarkdown = () => {
    const md = datasheetToMarkdown(ds);
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(md);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="modal-backdrop ds-backdrop" onMouseDown={() => setDatasheetDefId(null)}>
      <div className="ds-modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span className="ds-header-title">
            <BookOpen size={16} /> Hoja de Datos / Manual Técnico — {def.name}
          </span>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setDatasheetDefId(null)}
            title="Cerrar manual"
          >
            <X size={16} />
          </button>
        </div>

        <div className="ds-body">
          <div className="ds-hero">
            <DatasheetSymbolPreview def={def} />
            <div className="ds-hero-info">
              <h3>{ds.title}</h3>
              <div className="ds-badges">
                <span className="ds-badge">{ds.family}</span>
                <span className="ds-badge accent">{ds.signalType}</span>
              </div>
              <div className="ds-meta-line">
                <strong>Códigos típicos en plano:</strong> {ds.typicalCodes}
              </div>
              <div className="ds-meta-line">
                <strong>Conector / Pines:</strong> {ds.connectorInfo}
              </div>
              <p className="ds-summary">{ds.summary}</p>
            </div>
          </div>

          <section className="ds-section">
            <h4>Principio de Funcionamiento</h4>
            <p>{ds.principle}</p>
          </section>

          <section className="ds-section">
            <h4>Especificaciones Técnicas</h4>
            <table className="ds-table">
              <thead>
                <tr>
                  <th>Parámetro</th>
                  <th>Especificación</th>
                </tr>
              </thead>
              <tbody>
                {ds.specs.map((row) => (
                  <tr key={row.label}>
                    <td>{row.label}</td>
                    <td className="mono">{row.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="ds-section">
            <h4>Asignación de Pines ("Agujas") y Valores Medibles</h4>
            <table className="ds-table">
              <thead>
                <tr>
                  <th>Pin / Aguja</th>
                  <th>Color</th>
                  <th>Función</th>
                  <th>Valor medible con multímetro</th>
                </tr>
              </thead>
              <tbody>
                {ds.pins.map((row) => (
                  <tr key={row.pin}>
                    <td className="mono">{row.pin}</td>
                    <td>
                      {row.wireColor ? (
                        <span className="ds-color-chip">
                          {row.colorHex && (
                            <span
                              className="ds-color-dot"
                              style={{ background: row.colorHex }}
                            />
                          )}
                          {row.wireColor}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>{row.signal}</td>
                    <td className="mono">{row.measurable}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {ds.curve && ds.curve.length > 0 && (
            <section className="ds-section">
              <h4>Curva de Calibración / Tabla de Conversión</h4>
              <table className="ds-table">
                <thead>
                  <tr>
                    <th>Magnitud Física</th>
                    <th>Señal Eléctrica</th>
                    <th>Observación</th>
                  </tr>
                </thead>
                <tbody>
                  {ds.curve.map((c) => (
                    <tr key={c.physical}>
                      <td className="mono">{c.physical}</td>
                      <td className="mono ds-val-green">{c.electrical}</td>
                      <td>{c.note ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          <section className="ds-section">
            <h4>Diagnóstico Eléctrico Paso a Paso</h4>
            <ul className="ds-list">
              {ds.diagnostics.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
            {ds.faultThresholds && ds.faultThresholds.length > 0 && (
              <div className="ds-fault-box">
                <strong>Umbrales de Falla en Controlador:</strong>
                <ul>
                  {ds.faultThresholds.map((ft, idx) => (
                    <li key={idx}>{ft}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section className="ds-section ds-safety">
            <h4>
              <ShieldAlert size={14} /> Seguridad en Medición
            </h4>
            <p>{ds.safetyNotes}</p>
          </section>

          <section className="ds-section ds-simu-tip">
            <h4>Cómo probarlo en CircuitMay</h4>
            <p>{ds.simuplantGuide}</p>
          </section>
        </div>

        <div className="modal-footer ds-footer">
          <button type="button" className="secondary-btn" onClick={handleCopyMarkdown}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Copiado en Markdown' : 'Copiar ficha (Markdown)'}
          </button>
          <button
            type="button"
            className="primary-btn"
            onClick={() => setDatasheetDefId(null)}
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
