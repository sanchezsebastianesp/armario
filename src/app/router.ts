import { useSyncExternalStore } from 'react';
import { parseRoute, type RouteId } from './routes';

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

const getSnapshot = () => window.location.hash;
const getServerSnapshot = () => '';

/** Router mínimo por hash: funciona en GitHub Pages sin configuración del servidor. */
export function useRoute(): RouteId {
  return parseRoute(useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot));
}

export function navigate(route: RouteId): void {
  window.location.hash = '/' + route;
}

export function routeHref(route: RouteId): string {
  return '#/' + route;
}
