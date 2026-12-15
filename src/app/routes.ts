import { Calendar, Layers, Shirt, Sun, type LucideIcon } from 'lucide-react';

/** Nombre provisional de la app: se decide más adelante. */
export const APP_NAME = 'Armario';

export type TabId = 'hoy' | 'armario' | 'crear' | 'diario';
export type RouteId = TabId | 'ajustes' | 'componentes' | 'estadisticas';

export const TABS: ReadonlyArray<{ id: TabId; label: string; icon: LucideIcon }> = [
  { id: 'hoy', label: 'Hoy', icon: Sun },
  { id: 'armario', label: 'Armario', icon: Shirt },
  { id: 'crear', label: 'Crear', icon: Layers },
  { id: 'diario', label: 'Diario', icon: Calendar },
];

export const ROUTE_TITLES: Record<RouteId, string> = {
  hoy: 'Hoy',
  armario: 'Armario',
  crear: 'Crear',
  diario: 'Diario',
  ajustes: 'Ajustes',
  componentes: 'Componentes',
  estadisticas: 'Estadísticas',
};

export const DEFAULT_ROUTE: RouteId = 'hoy';

/** Convierte `#/armario` en una ruta conocida; cualquier otra cosa vuelve a Hoy. */
export function parseRoute(hash: string): RouteId {
  const id = hash.replace(/^#\/?/, '');
  if (!Object.hasOwn(ROUTE_TITLES, id)) return DEFAULT_ROUTE;
  if (id === 'componentes' && !import.meta.env.DEV) return DEFAULT_ROUTE;
  return id as RouteId;
}
