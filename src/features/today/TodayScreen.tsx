import { useEffect, useMemo, useRef, useState } from 'react';
import { CircleOff, CloudSun, MapPin, PenLine, Plus, RotateCcw, Shirt, X } from 'lucide-react';
import { navigate } from '../../app/router';
import { Screen } from '../../app/Screen';
import { useGarments, type Garment } from '../../db';
import { AJUSTE_UBICACION, useAjuste } from '../../db/settings';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { Icon } from '../../ui/Icon';
import { avisoEdad, textoTiempo, tiempoDelDia, type Ubicacion } from '../../weather/openMeteo';
import { useTiempo, type EstadoTiempo } from '../../weather/useTiempo';
import { describirPrenda } from '../closet/labels';
import { AnchorSheet } from './AnchorSheet';
import { META_PRENDAS, Onboarding } from './Onboarding';
import { Pila } from './Pila';
import type { Modo } from './session';
import { TextoSheet } from './TextoSheet';
import { useHoyISO } from './useFecha';
import { useHoy } from './useHoy';
import styles from './TodayScreen.module.css';

function tituloFecha(): string {
  const text = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function LineaTiempo({ tiempo, hoy }: { tiempo: EstadoTiempo; hoy: string }) {
  if (tiempo.fase === 'cargando') {
    return (
      <p className={styles.estado}>
        <Icon icon={CloudSun} size={20} />
        <span>Consultando el tiempo…</span>
      </p>
    );
  }
  if (tiempo.fase === 'sinUbicacion') {
    return (
      <div className={styles.estado}>
        <Icon icon={MapPin} size={20} />
        <span>Sin tiempo: no has elegido ciudad</span>
        <Button variant="ghost" className={styles.enlace} onClick={() => navigate('ajustes')}>
          Elegir ciudad
        </Button>
      </div>
    );
  }
  if (tiempo.fase === 'error') {
    return (
      <p className={styles.estado}>
        <Icon icon={CloudSun} size={20} />
        <span>{tiempo.mensaje}</span>
      </p>
    );
  }
  return (
    <p className={styles.estado}>
      <Icon icon={CloudSun} size={20} />
      <span>
        {textoTiempo(tiempo.pronostico, hoy, { actual: !tiempo.antiguo && tiempo.horas < 3 })}
        {tiempo.antiguo && <span className={styles.aviso}>. {avisoEdad(tiempo.horas)}, sin conexión</span>}
      </span>
    </p>
  );
}

function descripcionModo(modo: Modo, garments: Garment[]): { texto: string; extra: string } {
  if (modo.tipo === 'ancla') {
    const g = garments.find((x) => x.id === modo.garmentId);
    return { texto: `Con ${g ? describirPrenda(g) : 'esa prenda'}`, extra: '' };
  }
  if (modo.tipo === 'texto') {
    return { texto: `Pides: ${modo.entendido.join(', ') || modo.texto}`, extra: modo.mensaje };
  }
  return { texto: '', extra: '' };
}

function Propuestas({ garments, tiempo, hoy }: { garments: Garment[]; tiempo: EstadoTiempo; hoy: string }) {
  const clave = tiempo.fase === 'ok' ? JSON.stringify(tiempoDelDia(tiempo.pronostico, hoy)) : 'null';
  const weather = useMemo(() => (JSON.parse(clave) as ReturnType<typeof tiempoDelDia>), [clave]);
  const { closet, modo, cambiarModo, cola, preparando, diag, agotado, anuncio, decidir, reiniciar } = useHoy(
    garments,
    { listo: tiempo.fase !== 'cargando', weather },
    hoy,
  );
  // Al decidir la última propuesta la pila (con el foco) desaparece: el foco pasa al aviso que la sustituye.
  const cuerpoRef = useRef<HTMLDivElement>(null);
  const hubo = useRef(false);
  useEffect(() => {
    if (cola.length > 0) {
      hubo.current = true;
      return;
    }
    if (!hubo.current || preparando) return;
    hubo.current = false;
    if (document.activeElement && document.activeElement !== document.body) return;
    const titulo = cuerpoRef.current?.querySelector('h2');
    if (titulo) {
      titulo.tabIndex = -1;
      titulo.focus();
    }
  }, [cola.length, preparando]);
  const [hoja, setHoja] = useState<'ancla' | 'texto' | null>(null);
  const cerrar = () => setHoja(null);
  const { texto, extra } = descripcionModo(modo, garments);

  const meta = (
    <div className={styles.meta}>
      <div className={styles.estados}>
        <div role="status" aria-live={tiempo.fase === 'cargando' ? 'off' : 'polite'}>
          <LineaTiempo tiempo={tiempo} hoy={hoy} />
        </div>
        <p className={styles.estado}>
          <Icon icon={CircleOff} size={20} />
          <span>Sin IA</span>
        </p>
      </div>
      <div className={styles.entradas}>
        <Button className={styles.entrada} icon={Shirt} onClick={() => setHoja('ancla')}>
          Con esta prenda…
        </Button>
        <Button className={styles.entrada} icon={PenLine} onClick={() => setHoja('texto')}>
          Describe lo que quieres
        </Button>
      </div>
      {modo.tipo !== 'hoy' && (
        <div className={styles.modo} role="group" aria-label="Propuestas filtradas">
          <p className={styles.modoTexto}>
            {texto}
            {extra && <span className={styles.aviso}> {extra}</span>}
          </p>
          <Button variant="ghost" icon={X} onClick={() => cambiarModo({ tipo: 'hoy' })}>
            Quitar
          </Button>
        </div>
      )}
    </div>
  );

  let cuerpo;
  if (preparando) {
    cuerpo = (
      <p className={styles.preparando} role="status">
        Preparando propuestas…
      </p>
    );
  } else if (cola.length > 0) {
    cuerpo = <Pila cartas={cola} closet={closet} garments={garments} onDecidir={decidir} />;
  } else if (agotado) {
    cuerpo = (
      <EmptyState
        icon={RotateCcw}
        tone="lilac"
        title="Has visto todas las propuestas"
        text="Ya no quedan outfits nuevos con lo que tienes y el tiempo de hoy. Puedes volver a verlos o describir lo que quieres."
      >
        <Button variant="primary" size="lg" icon={RotateCcw} onClick={reiniciar}>
          Volver a verlas
        </Button>
      </EmptyState>
    );
  } else {
    cuerpo = (
      <EmptyState
        icon={Shirt}
        tone="peach"
        title="No encuentro propuestas"
        text={diag?.messages[0] ?? 'Con estas prendas no sale ninguna combinación que encaje. Prueba a añadir alguna más.'}
      >
        {modo.tipo === 'hoy' ? (
          <Button variant="primary" size="lg" icon={Plus} onClick={() => navigate('armario')}>
            Añadir prenda
          </Button>
        ) : (
          <Button variant="primary" size="lg" icon={X} onClick={() => cambiarModo({ tipo: 'hoy' })}>
            Volver a las de hoy
          </Button>
        )}
      </EmptyState>
    );
  }

  return (
    <Screen title={tituloFecha()} meta={meta}>
      <div ref={cuerpoRef}>{cuerpo}</div>
      <div className="visually-hidden" role="status" aria-live="polite">
        {anuncio}
      </div>
      <AnchorSheet
        open={hoja === 'ancla'}
        onClose={cerrar}
        garments={garments}
        onElegir={(g) => {
          cambiarModo({ tipo: 'ancla', garmentId: g.id });
          cerrar();
        }}
      />
      <TextoSheet
        open={hoja === 'texto'}
        onClose={cerrar}
        onAplicar={(m) => {
          cambiarModo(m);
          cerrar();
        }}
      />
    </Screen>
  );
}

export function TodayScreen() {
  const garments = useGarments();
  const ubicacion = useAjuste<Ubicacion>(AJUSTE_UBICACION);
  const tiempo = useTiempo(ubicacion);
  const hoy = useHoyISO();

  if (garments === undefined) return <Screen title={tituloFecha()}>{null}</Screen>;
  if (garments.length < META_PRENDAS) {
    return (
      <Screen title={tituloFecha()}>
        <Onboarding total={garments.length} />
      </Screen>
    );
  }
  return <Propuestas garments={garments} tiempo={tiempo} hoy={hoy} />;
}
