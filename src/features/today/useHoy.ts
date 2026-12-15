// Estado de Hoy: mazo de propuestas, modo (hoy, ancla, texto libre) y aprendizaje con los swipes.
// Cada decisión actualiza el modelo al momento (para que la siguiente propuesta ya lo use) y lo
// guarda en IndexedDB en segundo plano y en orden.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { newModel, prepararArmario, type Diagnostics, type ModelState, type ScoredOutfit, type SwipeLite, type Weather } from '../../engine';
import { db, type Garment } from '../../db';
import type { Closet } from '../../engine/prepare';
import { ponerseHoy, registrarSwipe } from '../../db/hoy';
import { useToast } from '../../ui/Toast';
import { SLOT_LABELS } from '../closet/labels';
import {
  aplicarDecision,
  CARTAS_VISIBLES,
  crearMazo,
  haceDias,
  nombrePrenda,
  prendasDe,
  type Decision,
  type Modo,
} from './session';

type Estado = {
  cola: ScoredOutfit[];
  diag: Diagnostics | null;
  agotado: boolean;
  anuncio: string;
};

const VACIO: Estado = { cola: [], diag: null, agotado: false, anuncio: '' };

const VERBO: Record<Decision, string> = { no: 'No me gusta', si: 'Me gusta', hoy: 'Te lo pones hoy' };

export type Hoy = {
  closet: Closet;
  modo: Modo;
  cambiarModo: (modo: Modo) => void;
  cola: ScoredOutfit[];
  /** Todavía no se ha construido el mazo (cargando el modelo o el tiempo). */
  preparando: boolean;
  diag: Diagnostics | null;
  agotado: boolean;
  anuncio: string;
  decidir: (decision: Decision, clave?: string) => void;
  /** Vuelve a enseñar las propuestas ya vistas. */
  reiniciar: () => void;
};

export function useHoy(garments: Garment[], tiempo: { listo: boolean; weather: Weather | null }, ahora: string): Hoy {
  const toast = useToast();
  const closet = useMemo(() => prepararArmario(garments), [garments]);
  const [cargado, setCargado] = useState(false);
  const [modo, setModo] = useState<Modo>({ tipo: 'hoy' });
  const [reinicio, setReinicio] = useState(0);
  const [estado, setEstado] = useState<Estado>(VACIO);

  const aprendizaje = useRef<{ model: ModelState; swipes: SwipeLite[] }>({ model: newModel(), swipes: [] });
  const estadoRef = useRef<Estado>(VACIO);
  const vistas = useRef(new Set<string>());
  const cadena = useRef<Promise<unknown>>(Promise.resolve());
  const ultimo = useRef({ closet, garments, modo, weather: tiempo.weather, ahora });
  ultimo.current = { closet, garments, modo, weather: tiempo.weather, ahora };

  const poner = useCallback((e: Estado) => {
    estadoRef.current = e;
    setEstado(e);
  }, []);

  // Modelo y swipes de los últimos 30 días (los dislikes recientes excluyen esa combinación).
  const cargarAprendizaje = useCallback(async () => {
    const [fila, filas] = await Promise.all([db.model.get('model'), db.swipes.where('at').above(haceDias(30)).toArray()]);
    aprendizaje.current = {
      model: fila ? { w: fila.w, n: fila.n } : newModel(),
      swipes: filas.map((s) => ({ outfitKey: s.outfitKey, liked: s.liked, at: s.at })),
    };
  }, []);

  useEffect(() => {
    let vivo = true;
    cargarAprendizaje().then(() => {
      if (vivo) setCargado(true);
    });
    return () => {
      vivo = false;
    };
  }, [cargarAprendizaje]);

  // Mazo nuevo cuando cambia el armario, el tiempo, el modo o se reinicia. Si solo cambian el tiempo o el
  // armario, la carta de delante se conserva (si sigue siendo válida) para que no cambie bajo el dedo.
  const previo = useRef({ modo, reinicio });
  useEffect(() => {
    if (!cargado || !tiempo.listo) return;
    const mismaSesion = previo.current.modo === modo && previo.current.reinicio === reinicio;
    previo.current = { modo, reinicio };
    const delante = estadoRef.current.cola[0]?.key;
    const mazo = crearMazo({
      closet,
      modo,
      ahora,
      weather: tiempo.weather,
      swipes: aprendizaje.current.swipes,
      model: aprendizaje.current.model,
      vistas: vistas.current,
      conservar: mismaSesion && delante ? [delante] : [],
    });
    poner({ cola: mazo.cartas, diag: mazo.diagnostics, agotado: mazo.agotado, anuncio: estadoRef.current.anuncio });
  }, [cargado, tiempo.listo, tiempo.weather, closet, modo, ahora, reinicio, poner]);

  const cambiarModo = useCallback((m: Modo) => {
    vistas.current = new Set();
    setModo(m);
  }, []);

  const reiniciar = useCallback(() => {
    vistas.current = new Set();
    setReinicio((n) => n + 1);
  }, []);

  const decidir = useCallback(
    (decision: Decision, clave?: string) => {
      const actual = estadoRef.current;
      const carta = actual.cola[0];
      const u = ultimo.current;
      if (!carta) return;
      // Si el mazo cambió mientras la carta salía, la decisión no es de la carta que hay ahora delante.
      if (clave !== undefined && carta.key !== clave) return;
      const r = aplicarDecision(aprendizaje.current.model, u.closet, carta, decision);
      if (!r) {
        // La carta ya no se puede puntuar (sus prendas no están): se retira sin aprender nada.
        vistas.current.add(carta.key);
        const mazo = crearMazo({ closet: u.closet, modo: u.modo, ahora: u.ahora, weather: u.weather, swipes: aprendizaje.current.swipes, model: aprendizaje.current.model, vistas: vistas.current });
        poner({ ...estadoRef.current, cola: mazo.cartas, diag: mazo.diagnostics, agotado: mazo.agotado });
        return;
      }
      const at = new Date().toISOString();
      aprendizaje.current = {
        model: r.model,
        swipes: [...aprendizaje.current.swipes, { outfitKey: carta.key, liked: r.liked, at }],
      };
      vistas.current.add(carta.key);

      // Al ponérselo hoy, esas prendas pasan a "usadas hoy" y salen de las propuestas: el mazo se rehace ya, sin
      // esperar a que IndexedDB lo confirme, para no enseñar ni un momento una carta con lo que acaba de ponerse.
      const closetDespues =
        decision === 'hoy'
          ? prepararArmario(
              u.garments.map((g) =>
                Object.values(carta.items).includes(g.id) ? { ...g, wears: g.wears + 1, lastWorn: u.ahora } : g,
              ),
            )
          : u.closet;
      const mazo = crearMazo({
        closet: closetDespues,
        modo: u.modo,
        ahora: u.ahora,
        weather: u.weather,
        swipes: aprendizaje.current.swipes,
        model: r.model,
        vistas: vistas.current,
        // Las cartas que ya se ven detrás no cambian de sitio (salvo al ponérselo hoy, que cambia el armario).
        fijas: decision === 'hoy' ? [] : actual.cola.slice(1, CARTAS_VISIBLES),
      });
      const piezas = prendasDe(u.closet, carta).map((p) => nombrePrenda(p, SLOT_LABELS[p.slot].toLowerCase()));
      const siguiente = mazo.cartas[0]?.reason;
      poner({
        cola: mazo.cartas,
        diag: mazo.diagnostics,
        agotado: mazo.agotado,
        anuncio: `${VERBO[decision]}: ${piezas.join(', ')}.${siguiente ? ` Siguiente propuesta: ${siguiente}.` : ' No quedan más propuestas.'}`,
      });

      const base = { outfitKey: carta.key, liked: r.liked, features: r.features, peso: r.peso, model: r.model, at };
      const fuente = u.modo.tipo === 'ancla' ? 'ancla' : u.modo.tipo === 'texto' ? 'texto' : 'motor';
      cadena.current = cadena.current
        .then(async () => {
          if (decision === 'hoy') await ponerseHoy({ ...base, fecha: u.ahora, items: carta.items, fuente, motivo: carta.reason });
          else await registrarSwipe(base);
        })
        .then(() => {
          if (decision === 'hoy') toast.ok('Anotado: hoy te pones este outfit.');
        })
        .catch(async () => {
          toast.error('No he podido guardar tu respuesta en este móvil. La propuesta vuelve a la pila.');
          // Lo que no se guardó no cuenta: se vuelve al estado de IndexedDB y la carta vuelve a salir.
          await cargarAprendizaje().catch(() => undefined);
          vistas.current.delete(carta.key);
          setReinicio((n) => n + 1);
        });
    },
    [poner, toast, cargarAprendizaje],
  );

  return {
    closet,
    modo,
    cambiarModo,
    cola: estado.cola,
    preparando: !cargado || !tiempo.listo || estado === VACIO,
    diag: estado.diag,
    agotado: estado.agotado,
    anuncio: estado.anuncio,
    decidir,
    reiniciar,
  };
}
