/**
 * Diálogo "Elegir Dispositivos" (Pick Devices) idéntico en concepto a Proteus ISIS:
 * - Búsqueda instantánea por palabras clave (tolerante a tildes/mayúsculas)
 * - Filtros en cascada: Categoría → Subcategoría → Fabricante/Familia
 * - Favoritos y Recientes
 * - Tabla de resultados (Dispositivo, Biblioteca, Descripción)
 * - Vista previa del símbolo en norma activa (IEC/ANSI) + parámetros por defecto
 * - Doble clic o Enter agrega a DEVICES sin cerrar el diálogo
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Search, Star, X } from 'lucide-react';
import type { ComponentDefinition } from '../core/types';
import { useAppStore } from '../editor/store';
import {
  getCategories,
  getManufacturers,
  getSubcategories,
  searchDefinitions,
} from '../library/registry';
import { drawComponentSymbol } from '../symbols/drawSymbol';

function SymbolPreviewCanvas({ def }: { def: ComponentDefinition | null }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const standard = useAppStore((s) => s.project.settings.standard);
  const theme = useAppStore((s) => s.project.settings.theme);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const w = 220;
    const h = 150;
    const backingW = Math.round(w * dpr);
    const backingH = Math.round(h * dpr);
    if (canvas.width !== backingW || canvas.height !== backingH) {
      canvas.width = backingW;
      canvas.height = backingH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = theme === 'dark' ? '#0b0f14' : '#f8fafc';
    ctx.fillRect(0, 0, w, h);

    if (!def) return;
    ctx.save();
    ctx.translate(w / 2, h / 2);
    const scale =
      def.symbolId === 'industrial_controller' ? 12 : def.pins.length > 6 ? 15 : 24;
    drawComponentSymbol(ctx, def, {
      standard,
      strokeColor: theme === 'dark' ? '#38bdf8' : '#0f172a',
      unitPx: scale,
    });
    ctx.restore();
  }, [def, standard, theme]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: 220, height: 150 }}
      className="preview-canvas"
    />
  );
}

export const PickDevicesDialog: React.FC = () => {
  const open = useAppStore((s) => s.pickDialogOpen);
  const setOpen = useAppStore((s) => s.setPickDialogOpen);
  const addDevice = useAppStore((s) => s.addDeviceToPalette);
  const palette = useAppStore((s) => s.project.devicesPalette);
  const favorites = useAppStore((s) => s.favorites);
  const recentDevices = useAppStore((s) => s.recentDevices);
  const toggleFavorite = useAppStore((s) => s.toggleFavorite);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('ALL');
  const [subcategory, setSubcategory] = useState('ALL');
  const [manufacturer, setManufacturer] = useState('ALL');
  const [filterMode, setFilterMode] = useState<'all' | 'fav' | 'recent'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [addedToast, setAddedToast] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const categories = useMemo(() => getCategories(), []);
  const subcategories = useMemo(() => getSubcategories(category), [category]);
  const manufacturers = useMemo(
    () => getManufacturers(category, subcategory),
    [category, subcategory]
  );

  const results = useMemo(
    () =>
      searchDefinitions({
        query,
        category,
        subcategory,
        manufacturer,
        onlyFavorites: filterMode === 'fav',
        favoriteIds: new Set(favorites),
        onlyRecent: filterMode === 'recent',
        recentIds: recentDevices,
      }),
    [query, category, subcategory, manufacturer, filterMode, favorites, recentDevices]
  );

  const activeDef = useMemo(
    () => results.find((r) => r.id === selectedId) ?? results[0] ?? null,
    [results, selectedId]
  );

  if (!open) return null;

  const handleAdd = (def: ComponentDefinition) => {
    if (def.stage && def.stage > 1) return;
    addDevice(def.id);
    setAddedToast(`Añadido "${def.name}" a DEVICES`);
    setTimeout(() => setAddedToast(null), 1600);
  };

  return (
    <div className="modal-backdrop" onMouseDown={() => setOpen(false)}>
      <div
        className="pick-modal"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
          if (e.key === 'Enter' && activeDef) {
            e.preventDefault();
            handleAdd(activeDef);
          }
        }}
      >
        <div className="modal-header">
          <span>Elegir Dispositivos (Pick Devices) — Catálogo SimuPlant</span>
          <button className="icon-btn" onClick={() => setOpen(false)} title="Cerrar">
            <X size={16} />
          </button>
        </div>

        <div className="pick-body">
          {/* Columna izquierda: Palabras clave y filtros en cascada */}
          <div className="pick-filters">
            <label className="field-label">Palabras clave:</label>
            <div className="search-box">
              <Search size={14} />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ej. IGBT, 7400, diodo, opamp..."
              />
            </div>

            <div className="quick-tabs">
              <button
                className={filterMode === 'all' ? 'active' : ''}
                onClick={() => setFilterMode('all')}
              >
                Todos
              </button>
              <button
                className={filterMode === 'fav' ? 'active' : ''}
                onClick={() => setFilterMode('fav')}
              >
                <Star size={12} /> Favoritos
              </button>
              <button
                className={filterMode === 'recent' ? 'active' : ''}
                onClick={() => setFilterMode('recent')}
              >
                <Clock size={12} /> Recientes
              </button>
            </div>

            <label className="field-label">Categoría:</label>
            <select
              size={6}
              className="cascade-list"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setSubcategory('ALL');
                setManufacturer('ALL');
              }}
            >
              <option value="ALL">(Todas las categorías)</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <label className="field-label">Subcategoría:</label>
            <select
              size={5}
              className="cascade-list"
              value={subcategory}
              onChange={(e) => {
                setSubcategory(e.target.value);
                setManufacturer('ALL');
              }}
            >
              <option value="ALL">(Todas)</option>
              {subcategories.map((sc) => (
                <option key={sc} value={sc}>
                  {sc}
                </option>
              ))}
            </select>

            <label className="field-label">Fabricante / Familia:</label>
            <select
              size={4}
              className="cascade-list"
              value={manufacturer}
              onChange={(e) => setManufacturer(e.target.value)}
            >
              <option value="ALL">(Todos)</option>
              {manufacturers.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          {/* Columna central: Tabla de resultados */}
          <div className="pick-results">
            <div className="results-meta">
              <span>
                Resultados: <strong>{results.length}</strong> dispositivos
              </span>
              {addedToast && <span className="toast-badge">{addedToast}</span>}
            </div>
            <div className="results-table-wrap">
              <table className="results-table">
                <thead>
                  <tr>
                    <th style={{ width: 24 }}></th>
                    <th>Dispositivo</th>
                    <th>Biblioteca</th>
                    <th>Descripción</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((def) => {
                    const isSel = activeDef?.id === def.id;
                    const isFav = favorites.includes(def.id);
                    const inPalette = palette.includes(def.id);
                    const isFuture = Boolean(def.stage && def.stage > 1);
                    return (
                      <tr
                        key={def.id}
                        className={`${isSel ? 'selected' : ''} ${isFuture ? 'disabled-row' : ''}`}
                        onClick={() => setSelectedId(def.id)}
                        onDoubleClick={() => handleAdd(def)}
                      >
                        <td>
                          <button
                            className="star-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleFavorite(def.id);
                            }}
                            title="Favorito"
                          >
                            <Star size={12} fill={isFav ? '#facc15' : 'none'} color={isFav ? '#facc15' : '#64748b'} />
                          </button>
                        </td>
                        <td className="mono">
                          {def.name}
                          {inPalette && <span className="in-dev-tag">✓</span>}
                        </td>
                        <td className="mono muted">{def.library}</td>
                        <td>
                          {def.description}
                          {isFuture && <span className="stage-badge">Etapa {def.stage}</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="pick-hint">
              Doble clic o Enter agrega a <strong>DEVICES</strong> sin cerrar. Puedes agregar varios seguidos.
            </div>
          </div>

          {/* Columna derecha: Vista previa del símbolo */}
          <div className="pick-preview">
            <div className="field-label">Vista previa del símbolo</div>
            <SymbolPreviewCanvas def={activeDef} />
            {activeDef && (
              <div className="preview-details">
                <div className="preview-title">{activeDef.name}</div>
                <div className="preview-sub">
                  {activeDef.category} / {activeDef.subcategory}
                </div>
                <div className="preview-sub">Fabricante: {activeDef.manufacturer}</div>
                {activeDef.packageName && (
                  <div className="preview-sub">Encapsulado: {activeDef.packageName}</div>
                )}
                <div className="preview-sub">Pines: {activeDef.pins.length}</div>
                {activeDef.disabledReason ? (
                  <div className="stage-warning">{activeDef.disabledReason}</div>
                ) : (
                  <button
                    className="primary-btn full-w"
                    style={{ marginTop: 10 }}
                    onClick={() => handleAdd(activeDef)}
                  >
                    + Añadir a DEVICES
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="modal-footer">
          <button className="secondary-btn" onClick={() => setOpen(false)}>
            Aceptar / Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
