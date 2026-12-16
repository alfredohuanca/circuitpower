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
import { BookOpen, Clock, Search, Star, X } from 'lucide-react';
import type { ComponentDefinition } from '../core/types';
import { useAppStore } from '../editor/store';
import { getMcuBoardSpec } from '../mcu/boards';
import {
  buildDefaultParams,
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
      def.symbolId === 'mcu_board'
        ? (() => {
            const spec = getMcuBoardSpec(def.id);
            return spec
              ? Math.min(18, Math.floor(w / (spec.boxHalfW * 2.8)), Math.floor(h / (spec.boxHalfH * 2.4)))
              : 9;
          })()
        : def.symbolId === 'plc_modular'
          ? 8.2
          : def.symbolId === 'industrial_controller'
            ? 12
            : def.symbolId === 'rocker_switch'
              ? 16
              : def.pins.length > 6
                ? 15
                : 24;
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
      style={{ width: 220, height: 150 }}
      className="preview-canvas"
    />
  );
}

function ensureVisibleInContainer(
  wrap: HTMLElement,
  el: HTMLElement,
  topInset = 0
): void {
  const wrapRect = wrap.getBoundingClientRect();
  const elRect = el.getBoundingClientRect();
  const minTop = wrapRect.top + topInset;
  if (elRect.top < minTop) {
    wrap.scrollTop = Math.max(0, wrap.scrollTop - (minTop - elRect.top));
  } else if (elRect.bottom > wrapRect.bottom) {
    wrap.scrollTop += elRect.bottom - wrapRect.bottom;
  }
}

interface CascadeListOption {
  value: string;
  label: string;
}

interface CascadeListBoxProps {
  ariaLabel: string;
  options: CascadeListOption[];
  value: string;
  onChange: (nextVal: string) => void;
  heightRows: number;
}

const CascadeListBox: React.FC<CascadeListBoxProps> = ({
  ariaLabel,
  options,
  value,
  onChange,
  heightRows,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const optRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const navByKeyRef = useRef(false);

  useEffect(() => {
    if (!navByKeyRef.current) return;
    navByKeyRef.current = false;
    const wrap = containerRef.current;
    const btn = optRefs.current[value];
    if (!wrap || !btn) return;
    ensureVisibleInContainer(wrap, btn, 2);
  }, [value]);

  const selectIndex = (idx: number, byKey: boolean) => {
    if (options.length === 0) return;
    const clamped = Math.max(0, Math.min(options.length - 1, idx));
    navByKeyRef.current = byKey;
    onChange(options[clamped].value);
  };

  return (
    <div
      ref={containerRef}
      role="listbox"
      aria-label={ariaLabel}
      tabIndex={0}
      className="cascade-listbox"
      style={{ height: heightRows * 22 + 6 }}
      onKeyDown={(e) => {
        if (options.length === 0) return;
        const curIdx = Math.max(
          0,
          options.findIndex((o) => o.value === value)
        );
        let nextIdx: number | null = null;
        if (e.key === 'ArrowDown') nextIdx = Math.min(options.length - 1, curIdx + 1);
        else if (e.key === 'ArrowUp') nextIdx = Math.max(0, curIdx - 1);
        else if (e.key === 'PageDown') nextIdx = Math.min(options.length - 1, curIdx + 4);
        else if (e.key === 'PageUp') nextIdx = Math.max(0, curIdx - 4);
        else if (e.key === 'Home') nextIdx = 0;
        else if (e.key === 'End') nextIdx = options.length - 1;
        if (nextIdx !== null) {
          e.preventDefault();
          e.stopPropagation();
          selectIndex(nextIdx, true);
        }
      }}
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              optRefs.current[opt.value] = el;
            }}
            type="button"
            role="option"
            aria-selected={selected}
            tabIndex={-1}
            className={`cascade-option ${selected ? 'selected' : ''}`}
            onMouseDown={(e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              navByKeyRef.current = false;
              onChange(opt.value);
              containerRef.current?.focus({ preventScroll: true });
            }}
            onClick={() => {
              navByKeyRef.current = false;
              onChange(opt.value);
            }}
            title={opt.label}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
};

export const PickDevicesDialog: React.FC = () => {
  const open = useAppStore((s) => s.pickDialogOpen);
  const setOpen = useAppStore((s) => s.setPickDialogOpen);
  const addDevice = useAppStore((s) => s.addDeviceToPalette);
  const palette = useAppStore((s) => s.project.devicesPalette);
  const favorites = useAppStore((s) => s.favorites);
  const recentDevices = useAppStore((s) => s.recentDevices);
  const toggleFavorite = useAppStore((s) => s.toggleFavorite);
  const setDatasheetDefId = useAppStore((s) => s.setDatasheetDefId);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('ALL');
  const [subcategory, setSubcategory] = useState('ALL');
  const [manufacturer, setManufacturer] = useState('ALL');
  const [filterMode, setFilterMode] = useState<'all' | 'fav' | 'recent'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [addedToast, setAddedToast] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const tableWrapRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});
  const navSourceRef = useRef<'keyboard' | 'mouse'>('mouse');

  useEffect(() => {
    if (open) {
      setQuery('');
      setCategory('ALL');
      setSubcategory('ALL');
      setManufacturer('ALL');
      setFilterMode('all');
      setSelectedId(null);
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

  useEffect(() => {
    if (!open || !activeDef) return;
    if (navSourceRef.current !== 'keyboard') return;
    navSourceRef.current = 'mouse';

    const wrap = tableWrapRef.current;
    const row = rowRefs.current[activeDef.id];
    if (!wrap || !row) return;

    const theadHeight =
      wrap.querySelector('thead')?.getBoundingClientRect().height ?? 26;
    ensureVisibleInContainer(wrap, row, theadHeight);
  }, [activeDef, open]);

  if (!open) return null;

  const clearAllFilters = () => {
    setQuery('');
    setCategory('ALL');
    setSubcategory('ALL');
    setManufacturer('ALL');
    setFilterMode('all');
    setSelectedId(null);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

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
          if (e.key === 'Escape') {
            if (!useAppStore.getState().datasheetDefId) setOpen(false);
            return;
          }
          if (e.key === 'Enter' && activeDef) {
            e.preventDefault();
            handleAdd(activeDef);
            return;
          }
          const targetEl = e.target as HTMLElement | null;
          const tag = targetEl?.tagName;
          const inListbox = Boolean(targetEl?.closest('[role="listbox"]'));
          if (tag !== 'SELECT' && !inListbox && results.length > 0) {
            const curIdx = activeDef ? results.findIndex((r) => r.id === activeDef.id) : 0;
            const safeCur = curIdx >= 0 ? curIdx : 0;
            let nextIdx: number | null = null;
            if (e.key === 'ArrowDown') nextIdx = Math.min(results.length - 1, safeCur + 1);
            else if (e.key === 'ArrowUp') nextIdx = Math.max(0, safeCur - 1);
            else if (e.key === 'PageDown') nextIdx = Math.min(results.length - 1, safeCur + 8);
            else if (e.key === 'PageUp') nextIdx = Math.max(0, safeCur - 8);
            else if (tag !== 'INPUT' && e.key === 'Home') nextIdx = 0;
            else if (tag !== 'INPUT' && e.key === 'End') nextIdx = results.length - 1;
            if (nextIdx !== null) {
              e.preventDefault();
              navSourceRef.current = 'keyboard';
              setSelectedId(results[nextIdx].id);
            }
          }
        }}
      >
        <div className="modal-header">
          <span>Elegir Dispositivos (Pick Devices) — Catálogo CircuitMay</span>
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
              {query.length > 0 && (
                <button
                  type="button"
                  className="search-clear-btn"
                  onClick={() => {
                    setQuery('');
                    inputRef.current?.focus();
                  }}
                  title="Limpiar búsqueda"
                  aria-label="Limpiar búsqueda"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="quick-tabs">
              <button
                type="button"
                className={filterMode === 'all' ? 'active' : ''}
                onClick={() => {
                  navSourceRef.current = 'mouse';
                  setFilterMode('all');
                  setSelectedId(null);
                }}
              >
                Todos
              </button>
              <button
                type="button"
                className={filterMode === 'fav' ? 'active' : ''}
                onClick={() => {
                  navSourceRef.current = 'mouse';
                  setFilterMode('fav');
                  setSelectedId(null);
                }}
              >
                <Star size={12} /> Favoritos
              </button>
              <button
                type="button"
                className={filterMode === 'recent' ? 'active' : ''}
                onClick={() => {
                  navSourceRef.current = 'mouse';
                  setFilterMode('recent');
                  setSelectedId(null);
                }}
              >
                <Clock size={12} /> Recientes
              </button>
            </div>

            <label className="field-label">Categoría:</label>
            <CascadeListBox
              ariaLabel="Categoría"
              heightRows={6}
              value={category}
              options={[
                { value: 'ALL', label: '(Todas las categorías)' },
                ...categories.map((c) => ({ value: c, label: c })),
              ]}
              onChange={(nextCat) => {
                navSourceRef.current = 'mouse';
                setCategory(nextCat);
                setSubcategory('ALL');
                setManufacturer('ALL');
                setSelectedId(null);
                if (nextCat !== 'ALL' && query.trim().length > 0) {
                  const hits = searchDefinitions({
                    query,
                    category: nextCat,
                    subcategory: 'ALL',
                    manufacturer: 'ALL',
                    onlyFavorites: filterMode === 'fav',
                    favoriteIds: new Set(favorites),
                    onlyRecent: filterMode === 'recent',
                    recentIds: recentDevices,
                  });
                  if (hits.length === 0) setQuery('');
                }
              }}
            />

            <label className="field-label">Subcategoría:</label>
            <CascadeListBox
              ariaLabel="Subcategoría"
              heightRows={5}
              value={subcategory}
              options={[
                { value: 'ALL', label: '(Todas)' },
                ...subcategories.map((sc) => ({ value: sc, label: sc })),
              ]}
              onChange={(nextSub) => {
                navSourceRef.current = 'mouse';
                setSubcategory(nextSub);
                setManufacturer('ALL');
                setSelectedId(null);
              }}
            />

            <label className="field-label">Fabricante / Familia:</label>
            <CascadeListBox
              ariaLabel="Fabricante / Familia"
              heightRows={4}
              value={manufacturer}
              options={[
                { value: 'ALL', label: '(Todos)' },
                ...manufacturers.map((m) => ({ value: m, label: m })),
              ]}
              onChange={(nextMan) => {
                navSourceRef.current = 'mouse';
                setManufacturer(nextMan);
                setSelectedId(null);
              }}
            />
          </div>

          {/* Columna central: Tabla de resultados */}
          <div className="pick-results">
            <div className="results-meta">
              <span>
                Resultados: <strong>{results.length}</strong> dispositivos
              </span>
              {addedToast && <span className="toast-badge">{addedToast}</span>}
            </div>
            <div ref={tableWrapRef} className="results-table-wrap" tabIndex={0}>
              <table className="results-table">
                <thead>
                  <tr>
                    <th style={{ width: 24 }}></th>
                    <th>Dispositivo</th>
                    <th>Biblioteca</th>
                    <th>Descripción</th>
                    <th style={{ width: 32 }}></th>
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
                        ref={(el) => {
                          rowRefs.current[def.id] = el;
                        }}
                        className={`${isSel ? 'selected' : ''} ${isFuture ? 'disabled-row' : ''}`}
                        onMouseDown={(e) => {
                          if (e.button !== 0) return;
                          if ((e.target as HTMLElement).closest('button')) return;
                          navSourceRef.current = 'mouse';
                          setSelectedId(def.id);
                          tableWrapRef.current?.focus({ preventScroll: true });
                        }}
                        onClick={(e) => {
                          if ((e.target as HTMLElement).closest('button')) return;
                          navSourceRef.current = 'mouse';
                          setSelectedId(def.id);
                        }}
                        onDoubleClick={(e) => {
                          if ((e.target as HTMLElement).closest('button')) return;
                          handleAdd(def);
                        }}
                      >
                        <td>
                          <button
                            type="button"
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
                        <td className="row-add-cell">
                          {!isFuture && (
                            <button
                              type="button"
                              className="row-add-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                navSourceRef.current = 'mouse';
                                setSelectedId(def.id);
                                handleAdd(def);
                              }}
                              title={`Añadir ${def.name} a DEVICES`}
                              aria-label={`Añadir ${def.name} a DEVICES`}
                            >
                              +
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {results.length === 0 && (
                <div className="empty-results-box">
                  <span>
                    {query.trim()
                      ? `No se encontraron dispositivos para «${query.trim()}» con los filtros actuales.`
                      : 'No se encontraron dispositivos con los filtros actuales.'}
                  </span>
                  <button type="button" className="secondary-btn" onClick={clearAllFilters}>
                    Limpiar filtros
                  </button>
                </div>
              )}
            </div>
            <div className="pick-hint">
              ↑/↓ para recorrer · Doble clic o Enter agrega a <strong>DEVICES</strong> sin cerrar. Puedes agregar varios seguidos.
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
                <div className="preview-desc">{activeDef.description}</div>
                {(() => {
                  const mainSpecs = activeDef.params
                    .filter(
                      (p) =>
                        !p.advanced &&
                        !(typeof p.defaultValue === 'string' && p.defaultValue.startsWith('['))
                    )
                    .slice(0, 4);
                  if (mainSpecs.length === 0) return null;
                  return (
                    <div className="preview-specs">
                      {mainSpecs.map((p) => {
                        let valStr = String(p.defaultValue);
                        if (p.type === 'boolean') {
                          valStr = p.defaultValue ? 'Sí' : 'No';
                        } else if (p.type === 'select' && p.options) {
                          const found = p.options.find((o) => o.value === String(p.defaultValue));
                          if (found) valStr = found.label;
                        } else if (p.unit) {
                          valStr = `${valStr} ${p.unit}`;
                        }
                        return (
                          <div key={p.key} className="preview-spec-row">
                            <span className="preview-spec-key">{p.label}:</span>
                            <span className="preview-spec-val">{valStr}</span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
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
                <button
                  type="button"
                  className="secondary-btn full-w"
                  style={{ marginTop: 6 }}
                  onClick={() => setDatasheetDefId(activeDef.id)}
                >
                  <BookOpen size={13} /> Hoja de datos / Manual
                </button>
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
