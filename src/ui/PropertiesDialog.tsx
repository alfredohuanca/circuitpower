/**
 * Diálogo de Propiedades del Componente (abierto con doble clic o menú contextual).
 * Soporta entrada con prefijos SI (p, n, µ, m, k, M, G).
 */

import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { formatSI, parseSI } from '../core/si';
import { useAppStore } from '../editor/store';
import { getDefinitionById } from '../library/registry';

export const PropertiesDialog: React.FC = () => {
  const compId = useAppStore((s) => s.propertiesCompId);
  const setCompId = useAppStore((s) => s.setPropertiesCompId);
  const sheet = useAppStore((s) => s.getActiveSheet());
  const updateParams = useAppStore((s) => s.updateComponentParams);

  const comp = sheet.components.find((c) => c.id === compId) ?? null;
  const def = comp ? getDefinitionById(comp.definitionId) : undefined;

  const [refDes, setRefDes] = useState('');
  const [draftValues, setDraftValues] = useState<Record<string, string | boolean>>({});
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    if (!comp || !def) return;
    setRefDes(comp.refDes);
    const vals: Record<string, string | boolean> = {};
    for (const p of def.params) {
      const raw = comp.params[p.key] ?? p.defaultValue;
      if (p.type === 'boolean') vals[p.key] = Boolean(raw);
      else if (p.type === 'number') vals[p.key] = formatSI(Number(raw), '', 4).replace(/\s+/g, '');
      else vals[p.key] = String(raw);
    }
    setDraftValues(vals);
  }, [compId]);

  if (!comp || !def) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed: Record<string, number | string | boolean> = {};
    for (const p of def.params) {
      const v = draftValues[p.key];
      if (p.type === 'boolean') {
        parsed[p.key] = Boolean(v);
      } else if (p.type === 'number') {
        const num = parseSI(String(v));
        parsed[p.key] = Number.isFinite(num) ? num : Number(p.defaultValue);
      } else {
        parsed[p.key] = String(v ?? p.defaultValue);
      }
    }
    updateParams(comp.id, refDes, parsed);
    setCompId(null);
  };

  return (
    <div className="modal-backdrop" onMouseDown={() => setCompId(null)}>
      <form
        className="props-modal"
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={handleSave}
      >
        <div className="modal-header">
          <span>
            Editar Componente — {def.name} ({comp.refDes})
          </span>
          <button type="button" className="icon-btn" onClick={() => setCompId(null)}>
            <X size={16} />
          </button>
        </div>

        <div className="props-body">
          <div className="prop-row">
            <label>Referencia (RefDes):</label>
            <input value={refDes} onChange={(e) => setRefDes(e.target.value)} />
          </div>
          <div className="prop-row">
            <label>Modelo / Dispositivo:</label>
            <input value={`${def.name} (${def.manufacturer})`} disabled />
          </div>

          {def.params
            .filter((p) => showAdvanced || !p.advanced)
            .map((p) => (
              <div className="prop-row" key={p.key}>
                <label>
                  {p.label} {p.unit ? `(${p.unit})` : ''}:
                </label>
                {p.type === 'boolean' ? (
                  <input
                    type="checkbox"
                    checked={Boolean(draftValues[p.key])}
                    onChange={(e) =>
                      setDraftValues((prev) => ({ ...prev, [p.key]: e.target.checked }))
                    }
                  />
                ) : p.type === 'select' ? (
                  <select
                    value={String(draftValues[p.key] ?? p.defaultValue)}
                    onChange={(e) =>
                      setDraftValues((prev) => ({ ...prev, [p.key]: e.target.value }))
                    }
                  >
                    {p.options?.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={String(draftValues[p.key] ?? '')}
                    onChange={(e) =>
                      setDraftValues((prev) => ({ ...prev, [p.key]: e.target.value }))
                    }
                    placeholder="Ej. 10k, 4.7u, 100n"
                  />
                )}
              </div>
            ))}

          {def.params.some((p) => p.advanced) && (
            <label className="adv-toggle">
              <input
                type="checkbox"
                checked={showAdvanced}
                onChange={(e) => setShowAdvanced(e.target.checked)}
              />
              Mostrar parámetros avanzados
            </label>
          )}
          <div className="si-hint">
            Prefijos SI aceptados: p (10⁻¹²), n (10⁻⁹), u/µ (10⁻⁶), m (10⁻³), k (10³), M (10⁶), G (10⁹).
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="secondary-btn" onClick={() => setCompId(null)}>
            Cancelar
          </button>
          <button type="submit" className="primary-btn">
            Aceptar
          </button>
        </div>
      </form>
    </div>
  );
};
