import { useEffect, useId, useMemo, useRef, type KeyboardEvent, type RefObject } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform, type PanInfo } from 'motion/react';
import { Heart, Shirt, X } from 'lucide-react';
import type { Garment } from '../../db';
import type { ScoredOutfit } from '../../engine';
import type { Closet } from '../../engine/prepare';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { SLOT_LABELS } from '../closet/labels';
import { Collage, EASE, type Pieza } from './Collage';
import { CARTAS_VISIBLES, nombrePrenda, prendasDe, type Decision } from './session';
import styles from './Pila.module.css';

/** Se descarta al arrastrar más de este tramo del ancho; si no, vuelve en 220 ms. */
const UMBRAL = 0.3;
const GIRO_MAX = 12;
const SALIDA_S = 0.28;
const VUELTA_S = 0.22;
const FUNDIDO_S = 0.12;

type Salida = { salir: (d: Decision) => Promise<void> };

const limitar = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

function Contenido({ carta, closet, garments, animar }: { carta: ScoredOutfit; closet: Closet; garments: Map<string, Garment>; animar: boolean }) {
  const prendas = prendasDe(closet, carta);
  const piezas: Pieza[] = prendas.map((p) => ({ id: p.id, slot: p.slot, garment: garments.get(p.id) }));
  return (
    <>
      <Collage piezas={piezas} animar={animar} />
      <p className={styles.motivo}>{carta.reason}</p>
      <ul className={styles.prendas} aria-label="Prendas de esta propuesta">
        {prendas.map((p) => (
          <li key={p.id} className={styles.prenda}>
            {nombrePrenda(p, SLOT_LABELS[p.slot].toLowerCase())}
          </li>
        ))}
      </ul>
    </>
  );
}

function CartaFrente({
  carta,
  closet,
  garments,
  registrar,
  alSoltar,
  alTeclear,
  recuperarFoco,
}: {
  carta: ScoredOutfit;
  closet: Closet;
  garments: Map<string, Garment>;
  registrar: (s: Salida | null) => void;
  alSoltar: (d: Decision) => void;
  alTeclear: (d: Decision) => void;
  /** Si la decisión vino del teclado, la carta nueva recoge el foco para poder seguir con las flechas. */
  recuperarFoco: RefObject<boolean>;
}) {
  const reducir = useReducedMotion() ?? false;
  const ref = useRef<HTMLDivElement>(null);
  const ayuda = useId();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const opacidad = useMotionValue(reducir ? 0 : 1);
  const giro = useTransform(x, (v) => (reducir ? 0 : limitar(v / 20, -GIRO_MAX, GIRO_MAX)));
  const ancho = () => ref.current?.offsetWidth ?? 320;
  const avance = (sentido: 1 | -1) => useTransform(x, (v) => limitar((v * sentido) / (ancho() * UMBRAL), 0, 1));
  // Los indicadores crecen con la distancia arrastrada: texto e icono, no solo color.
  const verSi = avance(1);
  const verNo = avance(-1);
  const escalaSi = useTransform(verSi, [0, 1], [0.8, 1]);
  const escalaNo = useTransform(verNo, [0, 1], [0.8, 1]);

  useEffect(() => {
    if (!recuperarFoco.current) return;
    recuperarFoco.current = false;
    ref.current?.focus({ preventScroll: true });
  }, [recuperarFoco]);

  // Con movimiento reducido la carta entra con un fundido de 120 ms.
  useEffect(() => {
    if (reducir) animate(opacidad, 1, { duration: FUNDIDO_S });
  }, [reducir, opacidad]);

  useEffect(() => {
    registrar({
      async salir(d) {
        if (reducir) {
          await animate(opacidad, 0, { duration: FUNDIDO_S });
          return;
        }
        const w = ancho();
        if (d === 'hoy') await animate(y, -w * 1.4, { duration: SALIDA_S, ease: EASE });
        else await animate(x, (d === 'si' ? 1 : -1) * w * 1.3, { duration: SALIDA_S, ease: EASE });
      },
    });
    return () => registrar(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducir]);

  function terminarArrastre(_: unknown, info: PanInfo) {
    if (Math.abs(info.offset.x) > ancho() * UMBRAL) alSoltar(info.offset.x > 0 ? 'si' : 'no');
    else animate(x, 0, { duration: VUELTA_S, ease: EASE });
  }

  function teclas(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    // Con la tecla mantenida se repetirían decisiones de cartas que no se han visto.
    if (e.repeat) return;
    alTeclear(e.key === 'ArrowRight' ? 'si' : 'no');
  }

  return (
    <motion.div
      ref={ref}
      className={styles.carta}
      style={{ x, y, rotate: giro, opacity: opacidad }}
      drag="x"
      dragMomentum={false}
      onDragEnd={terminarArrastre}
      tabIndex={0}
      role="group"
      aria-roledescription="propuesta"
      aria-label={`Propuesta: ${carta.reason}`}
      aria-describedby={ayuda}
      onKeyDown={teclas}
    >
      <Contenido carta={carta} closet={closet} garments={garments} animar={!reducir} />
      <motion.span className={`${styles.sello} ${styles.selloSi}`} style={{ opacity: verSi, scale: escalaSi }} aria-hidden="true">
        <Icon icon={Heart} size={20} />
        Me gusta
      </motion.span>
      <motion.span className={`${styles.sello} ${styles.selloNo}`} style={{ opacity: verNo, scale: escalaNo }} aria-hidden="true">
        <Icon icon={X} size={20} />
        No
      </motion.span>
      <span id={ayuda} className="visually-hidden">
        Flecha derecha: me gusta. Flecha izquierda: no.
      </span>
    </motion.div>
  );
}

type Props = {
  cartas: ScoredOutfit[];
  closet: Closet;
  garments: Garment[];
  /** `clave` es la carta que se ha animado: la decisión no se aplica a otra si el mazo cambió mientras tanto. */
  onDecidir: (d: Decision, clave: string) => void;
};

/** Pila de 3 cartas con swipe y botones. Las de atrás van a escala 0,96 y 8 px más arriba. */
export function Pila({ cartas, closet, garments, onDecidir }: Props) {
  const reducir = useReducedMotion() ?? false;
  const porId = useMemo(() => new Map(garments.map((g) => [g.id, g])), [garments]);
  const visibles = cartas.slice(0, CARTAS_VISIBLES);
  const frente = useRef<Salida | null>(null);
  const ocupado = useRef(false);
  const pideFoco = useRef(false);

  async function decidir(d: Decision) {
    if (ocupado.current || visibles.length === 0) return;
    const clave = visibles[0].key;
    ocupado.current = true;
    try {
      await frente.current?.salir(d);
    } finally {
      onDecidir(d, clave);
      ocupado.current = false;
    }
  }

  return (
    <>
      <div className={styles.pila}>
        {visibles
          .map((carta, i) => ({ carta, i }))
          .reverse()
          .map(({ carta, i }) => (
            <motion.div
              key={carta.key}
              className={styles.hueco}
              style={{ zIndex: CARTAS_VISIBLES - i, transformOrigin: 'top center' }}
              initial={false}
              animate={{ scale: 1 - 0.04 * i, y: -8 * i }}
              transition={reducir ? { duration: 0 } : { duration: 0.24, ease: EASE }}
              aria-hidden={i === 0 ? undefined : true}
              inert={i === 0 ? undefined : true}
            >
              {i === 0 ? (
                  <CartaFrente
                    carta={carta}
                    closet={closet}
                    garments={porId}
                    registrar={(s) => {
                      frente.current = s;
                    }}
                    alSoltar={decidir}
                    alTeclear={(d) => {
                      pideFoco.current = true;
                      decidir(d);
                    }}
                    recuperarFoco={pideFoco}
                  />
              ) : (
                <div className={styles.carta} />
              )}
            </motion.div>
          ))}
      </div>

      <div className={styles.acciones} role="group" aria-label="Qué hago con esta propuesta">
        <Button size="lg" icon={X} className={styles.accion} onClick={() => decidir('no')}>
          No
        </Button>
        <Button variant="primary" size="lg" icon={Shirt} className={styles.accion} onClick={() => decidir('hoy')}>
          Me lo pongo hoy
        </Button>
        <Button size="lg" icon={Heart} className={styles.accion} onClick={() => decidir('si')}>
          Me gusta
        </Button>
      </div>
    </>
  );
}
