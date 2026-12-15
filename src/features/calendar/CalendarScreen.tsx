import { useMemo, useState, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight, Pencil, Plus } from 'lucide-react';
import { navigate } from '../../app/router';
import { Screen } from '../../app/Screen';
import { useGarments, type Wear } from '../../db';
import { Button } from '../../ui/Button';
import { cx } from '../../ui/cx';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { diaDe, porId, resolver, useOutfits, useWearsEntre } from './datos';
import { capitalizar, diasDeSemana, etiquetaDia, etiquetaSemana, hoyIso, lunesDe, sumarDias } from './fechas';
import { HojaDia } from './HojaDia';
import { EstadoUso, ListaPrendas, Miniatura } from './piezas';
import { VistasDiario } from './VistasDiario';
import styles from './CalendarScreen.module.css';

/** Diario: lista de la semana (lunes a domingo) con lo que te pusiste o tienes planeado. */
export function CalendarScreen() {
  const hoy = hoyIso();
  const [lunes, setLunes] = useState(() => lunesDe(hoy));
  const [abierto, setAbierto] = useState<string | null>(null);

  const dias = diasDeSemana(lunes);
  const wears = useWearsEntre(dias[0], dias[6]);
  const garments = useGarments();
  const outfits = useOutfits();
  const prendas = useMemo(() => porId(garments), [garments]);
  const porDia = useMemo(() => {
    const m = new Map<string, Wear[]>();
    for (const w of wears ?? []) m.set(diaDe(w), [...(m.get(diaDe(w)) ?? []), w]);
    return m;
  }, [wears]);

  const cargado = wears !== undefined && garments !== undefined && outfits !== undefined;
  const estaSemana = lunesDe(hoy);
  const titulo = abierto ? capitalizar(etiquetaDia(abierto).largo) : '';

  return (
    <Screen title="Diario">
      <VistasDiario actual="diario" />

      <section className={styles.semana} aria-labelledby="diario-semana">
        <div className={styles.cabecera}>
          <button
            type="button"
            className={styles.flecha}
            aria-label="Semana anterior"
            onClick={() => setLunes(sumarDias(lunes, -7))}
          >
            <Icon icon={ChevronLeft} />
          </button>
          <h2 id="diario-semana" className={styles.rango} aria-live="polite">
            {etiquetaSemana(lunes)}
          </h2>
          <button
            type="button"
            className={styles.flecha}
            aria-label="Semana siguiente"
            onClick={() => setLunes(sumarDias(lunes, 7))}
          >
            <Icon icon={ChevronRight} />
          </button>
        </div>
        {lunes !== estaSemana && (
          <Button variant="ghost" className={styles.volver} onClick={() => setLunes(estaSemana)}>
            Volver a esta semana
          </Button>
        )}

        {/* La lista sale al momento (y con ella la cascada); lo apuntado llega cuando carga la base. */}
        <ol key={lunes} className={styles.dias} aria-label="Días de la semana">
          {dias.map((fecha, i) => {
            const registros = porDia.get(fecha) ?? [];
            const etiqueta = etiquetaDia(fecha);
            const esHoy = fecha === hoy;
            return (
              <li
                key={fecha}
                className={cx(styles.dia, esHoy && styles.hoy)}
                style={{ '--i': i } as CSSProperties}
                aria-current={esHoy ? 'date' : undefined}
              >
                <time dateTime={fecha} className={styles.fecha}>
                  <span aria-hidden="true">{etiqueta.corto}</span>
                  <span aria-hidden="true" className={cx(styles.numero, 'tabular')}>
                    {etiqueta.numero}
                  </span>
                  <span className="visually-hidden">{etiqueta.largo}</span>
                  {esHoy && <span className={styles.marcaHoy}>Hoy</span>}
                </time>

                <div className={styles.contenido}>
                  {!cargado ? null : registros.length === 0 ? (
                    <p className={styles.vacio}>{fecha > hoy ? 'Nada planeado' : 'Sin apuntar'}</p>
                  ) : (
                    registros.map((w) => {
                      const ps = resolver(w.garmentIds, prendas);
                      return (
                        <div key={w.id} className={styles.registro}>
                          <Miniatura prendas={ps} />
                          <div className={styles.detalle}>
                            <EstadoUso estado={w.status} />
                            <ListaPrendas prendas={ps} max={3} />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <button
                  type="button"
                  className={styles.accion}
                  aria-label={`${registros.length === 0 ? 'Apuntar' : 'Cambiar'} el ${etiqueta.largo}`}
                  onClick={() => setAbierto(fecha)}
                >
                  <Icon icon={registros.length === 0 ? Plus : Pencil} />
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      <div className={styles.dock}>
        <Button
          variant="primary"
          size="lg"
          block
          icon={Plus}
          onClick={() => {
            setLunes(estaSemana);
            setAbierto(hoy);
          }}
        >
          Apuntar hoy
        </Button>
      </div>

      <Sheet open={abierto !== null} onClose={() => setAbierto(null)} title={titulo}>
        {abierto !== null && cargado && (
          <HojaDia
            key={abierto}
            fecha={abierto}
            hoy={hoy}
            registros={porDia.get(abierto) ?? []}
            prendas={prendas}
            outfits={outfits}
            onCerrar={() => setAbierto(null)}
            onIrACrear={() => {
              setAbierto(null);
              navigate('crear');
            }}
          />
        )}
      </Sheet>
    </Screen>
  );
}

