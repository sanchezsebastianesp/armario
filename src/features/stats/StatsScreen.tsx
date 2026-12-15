import { useMemo, useState, type CSSProperties } from 'react';
import { ChartBar, CircleAlert, Hourglass, RotateCcw, TriangleAlert } from 'lucide-react';
import { navigate } from '../../app/router';
import { Screen } from '../../app/Screen';
import { useGarments } from '../../db';
import { Button } from '../../ui/Button';
import { cx } from '../../ui/cx';
import { EmptyState } from '../../ui/EmptyState';
import { Icon } from '../../ui/Icon';
import { describirPrenda } from '../closet/labels';
import { useOutfits, useWears } from '../calendar/datos';
import { hoyIso } from '../calendar/fechas';
import { Miniatura } from '../calendar/piezas';
import { VistasDiario } from '../calendar/VistasDiario';
import { resumir, type Fila } from './resumen';
import { useFalta } from './useFalta';
import styles from './StatsScreen.module.css';

type Periodo = '30' | 'total';
const NUNCA_VISIBLES = 6;

/** Barras horizontales: el número va siempre en texto (tabular); la barra solo lo acompaña. */
function Barras({ filas, etiqueta }: { filas: readonly Fila[]; etiqueta: string }) {
  return (
    <ol className={styles.barras} aria-label={etiqueta}>
      {filas.map((f, i) => (
        <li key={f.id} className={styles.barra} style={{ '--i': i } as CSSProperties}>
          {f.prendas.length > 0 && <Miniatura prendas={f.prendas} tam="sm" />}
          <div className={styles.barraCuerpo}>
            <p className={styles.barraTexto}>
              <span className={styles.barraEtiqueta}>{f.etiqueta}</span>
              <span className="visually-hidden">: </span>
              <span className={cx(styles.barraValor, 'tabular')}>{f.texto}</span>
            </p>
            <span className={styles.pista} aria-hidden="true">
              {f.proporcion > 0 && <span className={styles.relleno} style={{ width: `${Math.round(f.proporcion * 100)}%` }} />}
            </span>
          </div>
        </li>
      ))}
    </ol>
  );
}

function QueMeFalta({ garments, hoy }: { garments: Parameters<typeof useFalta>[0]; hoy: string }) {
  const r = useFalta(garments, hoy);
  return (
    <section className={styles.seccion} aria-labelledby="st-falta" aria-busy={r.estado === 'calculando'}>
      <h2 id="st-falta">Qué me falta</h2>
      <p className={styles.explica}>Los básicos que más outfits nuevos te abrirían con lo que ya tienes.</p>

      {r.estado === 'calculando' && (
        <p className={styles.nota} role="status">
          <Icon icon={Hourglass} size={20} />
          <span>Calculando combinaciones…</span>
        </p>
      )}

      {r.estado === 'error' && (
        <div className={styles.fallo}>
          <p className={styles.error} role="alert">
            <Icon icon={CircleAlert} size={20} />
            <span>No se ha podido hacer el cálculo. Inténtalo otra vez; si sigue fallando, recarga la app.</span>
          </p>
          <Button icon={RotateCcw} onClick={r.reintentar}>
            Reintentar
          </Button>
        </div>
      )}

      {r.estado === 'listo' && (
        <>
          {r.falta.estructura.map((t) => (
            <p key={t} className={styles.aviso}>
              <Icon icon={TriangleAlert} size={20} />
              <span>{t}</span>
            </p>
          ))}
          {r.falta.top.length > 0 ? (
            <ol className={styles.falta} aria-label="Básicos sugeridos">
              {r.falta.top.map((s, i) => (
                <li key={s.id} className={styles.sugerencia} style={{ '--i': i } as CSSProperties}>
                  {s.texto.startsWith(s.etiqueta) ? (
                    <>
                      <span className={styles.sugerenciaEtiqueta}>{s.etiqueta}</span>
                      <span className="tabular">{s.texto.slice(s.etiqueta.length)}</span>
                    </>
                  ) : (
                    s.texto
                  )}
                </li>
              ))}
            </ol>
          ) : (
            r.falta.estructura.length === 0 && (
              <p className={styles.vacio}>Ningún básico del catálogo te abriría outfits nuevos: ya le sacas partido a lo que tienes.</p>
            )
          )}
          <p className={styles.pie}>Cuenta los outfits con buena nota (0,7 o más) que solo saldrían gracias a ese básico.</p>
        </>
      )}
    </section>
  );
}

export function StatsScreen() {
  const hoy = hoyIso();
  const garments = useGarments();
  const wears = useWears();
  const outfits = useOutfits();
  const [periodo, setPeriodo] = useState<Periodo>('30');
  const [verTodas, setVerTodas] = useState(false);

  const resumen = useMemo(
    () => (garments && wears && outfits ? resumir(garments, wears, outfits, hoy) : null),
    [garments, wears, outfits, hoy],
  );

  if (!resumen) {
    return (
      <Screen title="Estadísticas">
        <VistasDiario actual="estadisticas" />
      </Screen>
    );
  }

  if (resumen.totalPrendas === 0) {
    return (
      <Screen title="Estadísticas">
        <VistasDiario actual="estadisticas" />
        <EmptyState
          icon={ChartBar}
          tone="peach"
          title="Aún no hay nada que contar"
          text="Añade prendas y apunta en el Diario lo que te pones: aquí verás qué usas más y qué te falta."
        >
          <Button onClick={() => navigate('armario')}>Ir al armario</Button>
        </EmptyState>
      </Screen>
    );
  }

  const masUsadas = periodo === '30' ? resumen.masUsadas30 : resumen.masUsadasTotal;
  const nunca = verTodas ? resumen.nuncaUsadas : resumen.nuncaUsadas.slice(0, NUNCA_VISIBLES);

  return (
    <Screen title="Estadísticas">
      <VistasDiario actual="estadisticas" />

      <section className={styles.seccion} aria-labelledby="st-usado">
        <h2 id="st-usado">Lo más usado</h2>
        <div className={styles.periodos} role="group" aria-label="Periodo">
          {(
            [
              ['30', 'Últimos 30 días'],
              ['total', 'En total'],
            ] as const
          ).map(([id, texto]) => (
            <button
              key={id}
              type="button"
              className={cx(styles.periodo, periodo === id && styles.periodoActivo)}
              aria-pressed={periodo === id}
              onClick={() => setPeriodo(id)}
            >
              {texto}
            </button>
          ))}
        </div>
        {masUsadas.length > 0 ? (
          <Barras key={periodo} filas={masUsadas} etiqueta={periodo === '30' ? 'Más usadas en los últimos 30 días' : 'Más usadas en total'} />
        ) : (
          <p className={styles.vacio}>
            {periodo === '30'
              ? 'En los últimos 30 días no has apuntado nada como «Me lo puse».'
              : 'Todavía no has usado ninguna prenda. Apúntalo en el Diario cuando te pongas algo.'}
          </p>
        )}
      </section>

      <section className={styles.seccion} aria-labelledby="st-nunca">
        <h2 id="st-nunca">Nunca usadas</h2>
        {resumen.nuncaUsadas.length === 0 ? (
          <p className={styles.vacio}>Has usado todas tus prendas al menos una vez.</p>
        ) : (
          <>
            <p className={cx(styles.explica, 'tabular')}>
              {resumen.nuncaUsadas.length} de {resumen.totalPrendas} prendas sin estrenar.
            </p>
            <ul className={styles.nunca} aria-label="Prendas nunca usadas">
              {nunca.map((g) => (
                <li key={g.id} className={styles.nuncaFila}>
                  <Miniatura prendas={[g]} tam="sm" />
                  <span>{describirPrenda(g)}</span>
                </li>
              ))}
            </ul>
            {resumen.nuncaUsadas.length > NUNCA_VISIBLES && (
              <Button variant="ghost" aria-expanded={verTodas} onClick={() => setVerTodas(!verTodas)}>
                {verTodas ? 'Ver menos' : `Ver las ${resumen.nuncaUsadas.length}`}
              </Button>
            )}
          </>
        )}
      </section>

      <section className={styles.seccion} aria-labelledby="st-categoria">
        <h2 id="st-categoria">Uso por categoría</h2>
        <Barras filas={resumen.porCategoria} etiqueta="Usos por categoría" />
      </section>

      <section className={styles.seccion} aria-labelledby="st-favoritos">
        <h2 id="st-favoritos">Outfits favoritos más repetidos</h2>
        {resumen.favoritosRepetidos.length > 0 ? (
          <Barras filas={resumen.favoritosRepetidos} etiqueta="Outfits favoritos por usos" />
        ) : (
          <p className={styles.vacio}>Cuando te pongas un outfit favorito, aquí verás cuántas veces lo repites.</p>
        )}
      </section>

      <QueMeFalta garments={garments} hoy={hoy} />
    </Screen>
  );
}
