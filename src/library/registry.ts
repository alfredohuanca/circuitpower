/**
 * Registro central de la biblioteca de componentes con soporte para plugins (Etapas 2–6),
 * búsqueda tolerante a tildes/mayúsculas, filtros en cascada, favoritos y recientes.
 */

import type { ComponentDefinition, SimuPlantPlugin } from '../core/types';
import { BUILTIN_COMPONENTS } from './catalogData';

const registryMap = new Map<string, ComponentDefinition>();
const installedPlugins: SimuPlantPlugin[] = [];

// Inicializar catálogo incorporado
for (const def of BUILTIN_COMPONENTS) {
  registryMap.set(def.id, def);
}

/**
 * Gancho extensible: registra un plugin de nuevos componentes y modelos en tiempo de ejecución.
 */
export function registerPlugin(plugin: SimuPlantPlugin): void {
  installedPlugins.push(plugin);
  for (const def of plugin.components) {
    registryMap.set(def.id, def);
  }
}

export function getInstalledPlugins(): SimuPlantPlugin[] {
  return [...installedPlugins];
}

export function getAllDefinitions(): ComponentDefinition[] {
  return Array.from(registryMap.values());
}

export function getDefinitionById(id: string): ComponentDefinition | undefined {
  return registryMap.get(id);
}

/** Normaliza texto eliminando tildes y pasando a minúsculas */
export function normalizeSearch(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export interface SearchFilter {
  query?: string;
  category?: string;
  subcategory?: string;
  manufacturer?: string;
  onlyFavorites?: boolean;
  favoriteIds?: Set<string>;
  onlyRecent?: boolean;
  recentIds?: string[];
}

export function searchDefinitions(filter: SearchFilter): ComponentDefinition[] {
  const q = normalizeSearch(filter.query ?? '');
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

  let items = getAllDefinitions();

  if (filter.onlyFavorites && filter.favoriteIds) {
    items = items.filter((d) => filter.favoriteIds!.has(d.id));
  }
  if (filter.onlyRecent && filter.recentIds) {
    const order = new Map(filter.recentIds.map((id, idx) => [id, idx]));
    items = items
      .filter((d) => order.has(d.id))
      .sort((a, b) => (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999));
  }

  if (filter.category && filter.category !== 'ALL') {
    items = items.filter((d) => d.category === filter.category);
  }
  if (filter.subcategory && filter.subcategory !== 'ALL') {
    items = items.filter((d) => d.subcategory === filter.subcategory);
  }
  if (filter.manufacturer && filter.manufacturer !== 'ALL') {
    items = items.filter((d) => d.manufacturer === filter.manufacturer);
  }

  if (tokens.length > 0) {
    items = items.filter((d) => {
      const hay = normalizeSearch(
        `${d.name} ${d.description} ${d.category} ${d.subcategory} ${d.manufacturer} ${d.library} ${d.aliases.join(' ')}`
      );
      return tokens.every((tok) => hay.includes(tok));
    });
  }

  return items;
}

export function getCategories(): string[] {
  return Array.from(new Set(getAllDefinitions().map((d) => d.category))).sort((a, b) =>
    a.localeCompare(b, 'es')
  );
}

export function getSubcategories(category?: string): string[] {
  const defs =
    category && category !== 'ALL'
      ? getAllDefinitions().filter((d) => d.category === category)
      : getAllDefinitions();
  return Array.from(new Set(defs.map((d) => d.subcategory))).sort((a, b) =>
    a.localeCompare(b, 'es')
  );
}

export function getManufacturers(category?: string, subcategory?: string): string[] {
  let defs = getAllDefinitions();
  if (category && category !== 'ALL') defs = defs.filter((d) => d.category === category);
  if (subcategory && subcategory !== 'ALL') defs = defs.filter((d) => d.subcategory === subcategory);
  return Array.from(new Set(defs.map((d) => d.manufacturer))).sort((a, b) =>
    a.localeCompare(b, 'es')
  );
}

/** Construye los parámetros iniciales de una instancia a partir de su definición */
export function buildDefaultParams(def: ComponentDefinition): Record<string, number | string | boolean> {
  const params: Record<string, number | string | boolean> = {};
  for (const p of def.params) {
    params[p.key] = p.defaultValue;
  }
  return params;
}
