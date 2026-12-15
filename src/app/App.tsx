import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { BuilderScreen } from '../features/builder/BuilderScreen';
import { CalendarScreen } from '../features/calendar/CalendarScreen';
import { ClosetScreen } from '../features/closet/ClosetScreen';
import { SettingsScreen } from '../features/settings/SettingsScreen';
import { StatsScreen } from '../features/stats/StatsScreen';
import { TodayScreen } from '../features/today/TodayScreen';
import { ToastProvider } from '../ui/Toast';
import { BottomNav } from './BottomNav';
import { useRoute } from './router';
import { APP_NAME, ROUTE_TITLES, type RouteId } from './routes';
import styles from './App.module.css';

// La galería de componentes solo existe en desarrollo y no entra en el build.
const Gallery = import.meta.env.DEV ? lazy(() => import('../features/gallery/Gallery')) : null;

function ScreenFor({ route }: { route: RouteId }) {
  switch (route) {
    case 'armario':
      return <ClosetScreen />;
    case 'crear':
      return <BuilderScreen />;
    case 'diario':
      return <CalendarScreen />;
    case 'estadisticas':
      return <StatsScreen />;
    case 'ajustes':
      return <SettingsScreen />;
    case 'componentes':
      return Gallery ? (
        <Suspense fallback={null}>
          <Gallery />
        </Suspense>
      ) : (
        <TodayScreen />
      );
    default:
      return <TodayScreen />;
  }
}

export function App() {
  const route = useRoute();
  const mainRef = useRef<HTMLElement>(null);
  const previous = useRef<RouteId | null>(null);
  const [announcement, setAnnouncement] = useState('');

  // En una barra de pestañas no se mueve el foco: se actualiza el título y se anuncia la pantalla.
  useEffect(() => {
    const title = ROUTE_TITLES[route];
    document.title = `${title} · ${APP_NAME}`;
    if (previous.current !== null && previous.current !== route) {
      setAnnouncement(title);
      window.scrollTo(0, 0);
      // Si el foco estaba en un botón de la pantalla anterior, ya no existe: lo recoge <main>.
      if (document.activeElement === document.body) mainRef.current?.focus({ preventScroll: true });
    }
    previous.current = route;
  }, [route]);

  return (
    <ToastProvider>
      <a
        className={styles.skip}
        href="#main"
        onClick={(e) => {
          // El router usa el hash: se evita navegar a #main y solo se enfoca <main>.
          e.preventDefault();
          mainRef.current?.focus();
        }}
      >
        Saltar al contenido
      </a>
      <div className={styles.shell}>
        <main id="main" ref={mainRef} tabIndex={-1} className={styles.main}>
          <ScreenFor route={route} />
        </main>
      </div>
      {/* Estadísticas es una vista del Diario: su pestaña sigue marcada. */}
      <BottomNav current={route === 'estadisticas' ? 'diario' : route} />
      <div className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </div>
    </ToastProvider>
  );
}
