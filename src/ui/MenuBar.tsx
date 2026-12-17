/**
 * Barra de menús (Archivo, Editar, Ver, Herramientas, Diseño, Biblioteca, Simulación, Ejemplos, Ayuda)
 * y barra de herramientas superior estilo Proteus ISIS.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  FilePlus2,
  FlipHorizontal2,
  FlipVertical2,
  FolderOpen,
  Grid3x3,
  Maximize2,
  Moon,
  PanelLeft,
  PanelRight,
  Presentation,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  SaveAll,
  Scissors,
  Sun,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
  ClipboardPaste,
} from 'lucide-react';
import { exportToSpiceNetlist, serializeProject } from '../core/serialization';
import { useAppStore } from '../editor/store';
import type { SimController } from '../engine/useSimulationWorker';
import { EXAMPLE_CIRCUITS } from '../examples/examples';
import { getDefinitionById } from '../library/registry';

function sanitizeFilename(raw: string): string {
  const clean = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .toLowerCase();
  return clean || 'circuito';
}

interface Props {
  simCtrl: SimController;
  onExportPng: () => void;
  onZoomFit: () => void;
}

export const MenuBar: React.FC<Props> = ({ simCtrl, onExportPng, onZoomFit }) => {
  const project = useAppStore((s) => s.project);
  const sheet = useAppStore((s) => s.getActiveSheet());
  const pastLen = useAppStore((s) => s.past.length);
  const futureLen = useAppStore((s) => s.future.length);
  const running = useAppStore((s) => s.running);

  const newProject = useAppStore((s) => s.newProject);
  const importProjectJson = useAppStore((s) => s.importProjectJson);
  const loadExample = useAppStore((s) => s.loadExample);
  const undo = useAppStore((s) => s.undo);
  const redo = useAppStore((s) => s.redo);
  const cutSelected = useAppStore((s) => s.cutSelected);
  const copySelected = useAppStore((s) => s.copySelected);
  const pasteClipboard = useAppStore((s) => s.pasteClipboard);
  const deleteSelected = useAppStore((s) => s.deleteSelected);
  const selectAll = useAppStore((s) => s.selectAll);
  const rotateSelected = useAppStore((s) => s.rotateSelected);
  const mirrorSelected = useAppStore((s) => s.mirrorSelected);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const updateMetadata = useAppStore((s) => s.updateMetadata);
  const setPickDialogOpen = useAppStore((s) => s.setPickDialogOpen);
  const setRunning = useAppStore((s) => s.setRunning);
  const viewport = useAppStore((s) => s.viewport);
  const setViewport = useAppStore((s) => s.setViewport);
  const refreshERC = useAppStore((s) => s.refreshERC);
  const showLeftPanel = useAppStore((s) => s.showLeftPanel);
  const showRightPanel = useAppStore((s) => s.showRightPanel);
  const toggleLeftPanel = useAppStore((s) => s.toggleLeftPanel);
  const toggleRightPanel = useAppStore((s) => s.toggleRightPanel);
  const togglePresentationMode = useAppStore((s) => s.togglePresentationMode);

  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const saveTitleInputRef = useRef<HTMLInputElement | null>(null);

  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftAuthor, setDraftAuthor] = useState('');
  const [draftRevision, setDraftRevision] = useState('');
  const [draftDescription, setDraftDescription] = useState('');

  const examplesByCategory = useMemo(() => {
    const map = new Map<string, typeof EXAMPLE_CIRCUITS>();
    for (const ex of EXAMPLE_CIRCUITS) {
      const list = map.get(ex.category) ?? [];
      list.push(ex);
      map.set(ex.category, list);
    }
    return Array.from(map.entries());
  }, []);

  const downloadText = (filename: string, content: string, mime = 'application/json') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSave = () => {
    const currentProject = useAppStore.getState().project;
    const name = `${sanitizeFilename(currentProject.metadata.title)}.circuitmay.json`;
    downloadText(name, serializeProject(currentProject));
    setOpenMenu(null);
  };

  const openSaveAs = () => {
    const meta = useAppStore.getState().project.metadata;
    setDraftTitle(meta.title);
    setDraftAuthor(meta.author);
    setDraftRevision(meta.revision);
    setDraftDescription(meta.description ?? '');
    setOpenMenu(null);
    setSaveAsOpen(true);
  };

  const buildUpdatedMetadata = () => {
    const currentMeta = useAppStore.getState().project.metadata;
    return {
      title: draftTitle.trim() || 'Mi Circuito',
      author: draftAuthor.trim() || currentMeta.author || 'Usuario CircuitMay',
      revision: draftRevision.trim() || currentMeta.revision || '1.0',
      date: new Date().toISOString().slice(0, 10),
      description: draftDescription.trim() || undefined,
    };
  };

  const handleConfirmSaveAs = (e?: React.FormEvent) => {
    e?.preventDefault();
    const currentProject = useAppStore.getState().project;
    const meta = buildUpdatedMetadata();
    updateMetadata(meta);
    const updatedProj = {
      ...currentProject,
      metadata: { ...currentProject.metadata, ...meta },
    };
    const name = `${sanitizeFilename(meta.title)}.circuitmay.json`;
    downloadText(name, serializeProject(updatedProj));
    setSaveAsOpen(false);
  };

  const handleRenameOnly = () => {
    const meta = buildUpdatedMetadata();
    updateMetadata(meta);
    setSaveAsOpen(false);
  };

  useEffect(() => {
    if (!saveAsOpen) return;
    const timer = window.setTimeout(() => {
      saveTitleInputRef.current?.focus();
      saveTitleInputRef.current?.select();
    }, 10);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setSaveAsOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [saveAsOpen]);

  useEffect(() => {
    const onSaveShortcut = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 's') return;
      e.preventDefault();
      if (e.shiftKey) {
        openSaveAs();
      } else {
        handleSave();
      }
    };
    window.addEventListener('keydown', onSaveShortcut);
    return () => window.removeEventListener('keydown', onSaveShortcut);
  }, []);

  const handleExportSpice = () => {
    const cir = exportToSpiceNetlist(project, sheet, getDefinitionById);
    downloadText(`${sanitizeFilename(project.metadata.title)}.cir`, cir, 'text/plain');
    setOpenMenu(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        importProjectJson(String(reader.result));
      } catch (err) {
        alert(`No se pudo abrir el proyecto: ${(err as Error).message}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const closeAnd = (fn: () => void) => () => {
    fn();
    setOpenMenu(null);
  };

  return (
    <>
    <header className="top-chrome" onMouseLeave={() => setOpenMenu(null)}>
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.circuitmay.json,.simuplant.json"
        style={{ display: 'none' }}
        onChange={handleFileChange}
      />

      {/* Barra de Menús */}
      <nav className="menu-bar">
        <div className="brand-pill">⚡ CircuitMay</div>

        <div className="menu-item-wrap">
          <button className="menu-trigger" onClick={() => setOpenMenu(openMenu === 'file' ? null : 'file')}>
            Archivo
          </button>
          {openMenu === 'file' && (
            <div className="menu-dropdown">
              <button onClick={closeAnd(newProject)}>Nuevo proyecto</button>
              <button onClick={closeAnd(() => fileInputRef.current?.click())}>
                Abrir proyecto (.circuitmay.json)...
              </button>
              <hr />
              <button onClick={handleSave}>Guardar proyecto (.circuitmay.json) (Ctrl+S)</button>
              <button onClick={openSaveAs}>Guardar como... (Ctrl+Shift+S)</button>
              <hr />
              <button onClick={handleExportSpice}>Exportar netlist SPICE (.cir)</button>
              <button onClick={closeAnd(onExportPng)}>Exportar esquema PNG</button>
            </div>
          )}
        </div>

        <div className="menu-item-wrap">
          <button className="menu-trigger" onClick={() => setOpenMenu(openMenu === 'edit' ? null : 'edit')}>
            Editar
          </button>
          {openMenu === 'edit' && (
            <div className="menu-dropdown">
              <button onClick={closeAnd(undo)} disabled={pastLen === 0}>Deshacer (Ctrl+Z)</button>
              <button onClick={closeAnd(redo)} disabled={futureLen === 0}>Rehacer (Ctrl+Y)</button>
              <hr />
              <button onClick={closeAnd(cutSelected)}>Cortar (Ctrl+X)</button>
              <button onClick={closeAnd(copySelected)}>Copiar (Ctrl+C)</button>
              <button onClick={closeAnd(pasteClipboard)}>Pegar (Ctrl+V)</button>
              <button onClick={closeAnd(deleteSelected)}>Eliminar (Supr)</button>
              <button onClick={closeAnd(selectAll)}>Seleccionar todo (Ctrl+A)</button>
              <hr />
              <button onClick={closeAnd(() => rotateSelected(90))}>Rotar 90° horario (R)</button>
              <button onClick={closeAnd(() => mirrorSelected('x'))}>Espejar horizontal (X)</button>
              <button onClick={closeAnd(() => mirrorSelected('y'))}>Espejar vertical (Y)</button>
            </div>
          )}
        </div>

        <div className="menu-item-wrap">
          <button className="menu-trigger" onClick={() => setOpenMenu(openMenu === 'view' ? null : 'view')}>
            Ver
          </button>
          {openMenu === 'view' && (
            <div className="menu-dropdown">
              <button onClick={closeAnd(() => setViewport({ zoom: Math.min(3, viewport.zoom * 1.2) }))}>Acercar</button>
              <button onClick={closeAnd(() => setViewport({ zoom: Math.max(0.3, viewport.zoom / 1.2) }))}>Alejar</button>
              <button onClick={closeAnd(onZoomFit)}>Zoom a todo (F8)</button>
              <hr />
              <button onClick={closeAnd(() => updateSettings({ showGrid: !project.settings.showGrid }))}>
                {project.settings.showGrid ? '✓ ' : ''}Rejilla de puntos
              </button>
              <button onClick={closeAnd(() => updateSettings({ showTitleBlock: !project.settings.showTitleBlock }))}>
                {project.settings.showTitleBlock ? '✓ ' : ''}Marco y cajetín normalizado
              </button>
              <button onClick={closeAnd(() => updateSettings({ showFloatingValues: !project.settings.showFloatingValues }))}>
                {project.settings.showFloatingValues ? '✓ ' : ''}Valores flotantes (V / I / P)
              </button>
              <hr />
              <button onClick={closeAnd(toggleLeftPanel)}>
                {showLeftPanel ? '✓ ' : ''}Panel izquierdo
              </button>
              <button onClick={closeAnd(toggleRightPanel)}>
                {showRightPanel ? '✓ ' : ''}Panel derecho
              </button>
              <button onClick={closeAnd(togglePresentationMode)}>
                Modo presentación (F9)
              </button>
              <hr />
              <button onClick={closeAnd(() => updateSettings({ theme: 'dark' }))}>
                {project.settings.theme === 'dark' ? '✓ ' : ''}Tema oscuro
              </button>
              <button onClick={closeAnd(() => updateSettings({ theme: 'light' }))}>
                {project.settings.theme === 'light' ? '✓ ' : ''}Tema claro
              </button>
            </div>
          )}
        </div>

        <div className="menu-item-wrap">
          <button className="menu-trigger" onClick={() => setOpenMenu(openMenu === 'design' ? null : 'design')}>
            Diseño
          </button>
          {openMenu === 'design' && (
            <div className="menu-dropdown">
              <button onClick={closeAnd(() => updateSettings({ standard: 'IEC' }))}>
                {project.settings.standard === 'IEC' ? '✓ ' : ''}Norma IEC 60617 (defecto)
              </button>
              <button onClick={closeAnd(() => updateSettings({ standard: 'ANSI' }))}>
                {project.settings.standard === 'ANSI' ? '✓ ' : ''}Norma ANSI / IEEE 315
              </button>
              <hr />
              <button onClick={closeAnd(() => updateSettings({ designationFormat: 'classic' }))}>
                {project.settings.designationFormat === 'classic' ? '✓ ' : ''}Designación clásica (R, C, Q, U)
              </button>
              <button onClick={closeAnd(() => updateSettings({ designationFormat: 'IEC81346' }))}>
                {project.settings.designationFormat === 'IEC81346' ? '✓ ' : ''}Designación IEC 81346
              </button>
              <hr />
              <button onClick={closeAnd(() => updateSettings({ sheetSize: 'A4' }))}>Hoja A4</button>
              <button onClick={closeAnd(() => updateSettings({ sheetSize: 'A3' }))}>Hoja A3</button>
              <button onClick={closeAnd(() => updateSettings({ sheetSize: 'A2' }))}>Hoja A2</button>
            </div>
          )}
        </div>

        <div className="menu-item-wrap">
          <button className="menu-trigger" onClick={() => setOpenMenu(openMenu === 'tools' ? null : 'tools')}>
            Herramientas
          </button>
          {openMenu === 'tools' && (
            <div className="menu-dropdown">
              <button onClick={closeAnd(refreshERC)}>Ejecutar verificación eléctrica (ERC)</button>
              <button onClick={handleExportSpice}>Generar netlist SPICE (.cir)</button>
            </div>
          )}
        </div>

        <div className="menu-item-wrap">
          <button className="menu-trigger" onClick={() => setOpenMenu(openMenu === 'library' ? null : 'library')}>
            Biblioteca
          </button>
          {openMenu === 'library' && (
            <div className="menu-dropdown">
              <button onClick={closeAnd(() => setPickDialogOpen(true))}>
                Elegir Dispositivos (P)...
              </button>
            </div>
          )}
        </div>

        <div className="menu-item-wrap">
          <button className="menu-trigger" onClick={() => setOpenMenu(openMenu === 'sim' ? null : 'sim')}>
            Simulación
          </button>
          {openMenu === 'sim' && (
            <div className="menu-dropdown">
              <button onClick={closeAnd(() => setRunning(!running))}>
                {running ? 'Pausar simulación' : 'Ejecutar simulación'}
              </button>
              <button onClick={closeAnd(() => simCtrl.reset())}>Reiniciar (t = 0)</button>
              <button onClick={closeAnd(() => simCtrl.step())}>Paso único</button>
            </div>
          )}
        </div>

        <div className="menu-item-wrap">
          <button
            className="menu-trigger highlight-menu"
            onClick={() => setOpenMenu(openMenu === 'examples' ? null : 'examples')}
          >
            Ejemplos ({EXAMPLE_CIRCUITS.length})
          </button>
          {openMenu === 'examples' && (
            <div className="menu-dropdown examples-dropdown">
              {examplesByCategory.map(([cat, list]) => (
                <div key={cat} className="ex-group">
                  <div className="ex-group-title">{cat}</div>
                  {list.map((ex) => (
                    <button
                      key={ex.id}
                      onClick={closeAnd(() => loadExample(ex.id))}
                      title={ex.description}
                    >
                      {ex.name}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="menu-item-wrap">
          <button className="menu-trigger" onClick={() => setOpenMenu(openMenu === 'help' ? null : 'help')}>
            Ayuda
          </button>
          {openMenu === 'help' && (
            <div className="menu-dropdown help-dropdown">
              <div className="help-card">
                <strong>Atajos de teclado (ISIS):</strong>
                <div><code>P</code> — Elegir Dispositivos</div>
                <div><code>W</code> — Dibujar cable ortogonal</div>
                <div><code>R</code> — Rotar 90° antes/después de colocar</div>
                <div><code>X / Y</code> — Espejar H / V</div>
                <div><code>Doble clic</code> — Editar propiedades</div>
                <div><code>Clic derecho</code> — Ver en Scope / Menú</div>
                <div><code>F8</code> — Zoom a todo | <code>F9</code> — Modo presentación</div>
                <div><code>Ctrl+S / Ctrl+Shift+S</code> — Guardar / Guardar como</div>
                <div><code>Esc</code> — Selección / Salir de presentación</div>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          className="project-title-badge"
          onClick={openSaveAs}
          title="Renombrar o Guardar como... (Ctrl+Shift+S)"
        >
          {project.metadata.title}
        </button>
      </nav>

      {/* Barra de Herramientas Superior */}
      <div className="top-toolbar">
        <button className="tb-btn" onClick={newProject} title="Nuevo proyecto">
          <FilePlus2 size={15} />
        </button>
        <button className="tb-btn" onClick={() => fileInputRef.current?.click()} title="Abrir .circuitmay.json">
          <FolderOpen size={15} />
        </button>
        <button className="tb-btn" onClick={handleSave} title="Guardar proyecto (.circuitmay.json) (Ctrl+S)">
          <Save size={15} />
        </button>
        <button className="tb-btn" onClick={openSaveAs} title="Guardar como... (Ctrl+Shift+S)">
          <SaveAll size={15} />
        </button>
        <span className="tb-sep" />
        <button className="tb-btn" onClick={undo} disabled={pastLen === 0} title="Deshacer (Ctrl+Z)">
          <Undo2 size={15} />
        </button>
        <button className="tb-btn" onClick={redo} disabled={futureLen === 0} title="Rehacer (Ctrl+Y)">
          <Redo2 size={15} />
        </button>
        <span className="tb-sep" />
        <button className="tb-btn" onClick={cutSelected} title="Cortar (Ctrl+X)">
          <Scissors size={15} />
        </button>
        <button className="tb-btn" onClick={copySelected} title="Copiar (Ctrl+C)">
          <Copy size={15} />
        </button>
        <button className="tb-btn" onClick={pasteClipboard} title="Pegar (Ctrl+V)">
          <ClipboardPaste size={15} />
        </button>
        <span className="tb-sep" />
        <button className="tb-btn" onClick={() => rotateSelected(90)} title="Rotar 90° horario (R)">
          <RotateCw size={15} />
        </button>
        <button className="tb-btn" onClick={() => rotateSelected(-90)} title="Rotar 90° antihorario">
          <RotateCcw size={15} />
        </button>
        <button className="tb-btn" onClick={() => mirrorSelected('x')} title="Espejar horizontal (X)">
          <FlipHorizontal2 size={15} />
        </button>
        <button className="tb-btn" onClick={() => mirrorSelected('y')} title="Espejar vertical (Y)">
          <FlipVertical2 size={15} />
        </button>
        <span className="tb-sep" />
        <button className="tb-btn" onClick={() => setViewport({ zoom: Math.min(3, viewport.zoom * 1.2) })} title="Acercar">
          <ZoomIn size={15} />
        </button>
        <button className="tb-btn" onClick={() => setViewport({ zoom: Math.max(0.3, viewport.zoom / 1.2) })} title="Alejar">
          <ZoomOut size={15} />
        </button>
        <button className="tb-btn" onClick={onZoomFit} title="Zoom a todo (F8)">
          <Maximize2 size={15} />
        </button>
        <button
          className={`tb-btn ${project.settings.showGrid ? 'active' : ''}`}
          onClick={() => updateSettings({ showGrid: !project.settings.showGrid })}
          title="Rejilla"
        >
          <Grid3x3 size={15} />
        </button>
        <span className="tb-sep" />
        <button
          className="tb-pill"
          onClick={() =>
            updateSettings({ standard: project.settings.standard === 'IEC' ? 'ANSI' : 'IEC' })
          }
          title="Cambiar norma de símbolos (IEC 60617 / ANSI IEEE 315)"
        >
          {project.settings.standard === 'IEC' ? 'IEC 60617' : 'ANSI 315'}
        </button>
        <button
          className="tb-btn"
          onClick={() =>
            updateSettings({ theme: project.settings.theme === 'dark' ? 'light' : 'dark' })
          }
          title="Alternar tema oscuro / claro"
        >
          {project.settings.theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>
        <button className="tb-btn" onClick={onExportPng} title="Exportar esquema PNG">
          <Download size={15} />
        </button>
        <span className="tb-sep" />
        <button
          className={`tb-btn ${showLeftPanel ? 'active' : ''}`}
          onClick={toggleLeftPanel}
          title={showLeftPanel ? 'Ocultar panel izquierdo' : 'Mostrar panel izquierdo'}
        >
          <PanelLeft size={15} />
        </button>
        <button
          className={`tb-btn ${showRightPanel ? 'active' : ''}`}
          onClick={toggleRightPanel}
          title={showRightPanel ? 'Ocultar panel derecho' : 'Mostrar panel derecho'}
        >
          <PanelRight size={15} />
        </button>
        <button
          className="tb-pill tb-pill-presentation"
          onClick={togglePresentationMode}
          title="Modo presentación: ocultar todos los controles (F9)"
        >
          <Presentation size={13} />
          <span>Presentación</span>
        </button>
      </div>
    </header>

    {saveAsOpen && (
      <div className="modal-backdrop" onClick={() => setSaveAsOpen(false)}>
        <form
          className="props-modal save-as-modal"
          onClick={(e) => e.stopPropagation()}
          onSubmit={handleConfirmSaveAs}
        >
          <div className="modal-header">
            <span>Guardar proyecto como...</span>
            <button type="button" className="icon-btn" onClick={() => setSaveAsOpen(false)} aria-label="Cerrar">
              <X size={16} />
            </button>
          </div>

          <div className="props-body">
            <div className="save-as-field">
              <label htmlFor="save-as-title">Nombre del circuito / proyecto</label>
              <input
                id="save-as-title"
                ref={saveTitleInputRef}
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="Ej. Inversor puente H 48V"
                required
              />
            </div>

            <div className="save-as-filename-preview">
              <span>Archivo:</span>
              <code>{sanitizeFilename(draftTitle || 'mi_circuito')}.circuitmay.json</code>
            </div>

            <div className="save-as-row-2">
              <div className="save-as-field">
                <label htmlFor="save-as-author">Autor (cajetín)</label>
                <input
                  id="save-as-author"
                  type="text"
                  value={draftAuthor}
                  onChange={(e) => setDraftAuthor(e.target.value)}
                  placeholder="Usuario CircuitMay"
                />
              </div>
              <div className="save-as-field">
                <label htmlFor="save-as-revision">Revisión</label>
                <input
                  id="save-as-revision"
                  type="text"
                  value={draftRevision}
                  onChange={(e) => setDraftRevision(e.target.value)}
                  placeholder="1.0"
                />
              </div>
            </div>

            <div className="save-as-field">
              <label htmlFor="save-as-desc">Descripción (opcional)</label>
              <input
                id="save-as-desc"
                type="text"
                value={draftDescription}
                onChange={(e) => setDraftDescription(e.target.value)}
                placeholder="Notas breves sobre el circuito"
              />
            </div>
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="secondary-btn"
              style={{ marginRight: 'auto' }}
              onClick={handleRenameOnly}
              title="Actualizar solo el nombre y metadatos en el esquema y cajetín sin descargar"
            >
              Solo renombrar
            </button>
            <button type="button" className="secondary-btn" onClick={() => setSaveAsOpen(false)}>
              Cancelar
            </button>
            <button type="submit" className="primary-btn">
              Guardar archivo
            </button>
          </div>
        </form>
      </div>
    )}
    </>
  );
};
