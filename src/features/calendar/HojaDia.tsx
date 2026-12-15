import { useId, useState } from 'react';
import { CalendarClock, Check, CircleAlert, CircleCheck, Star, Trash2 } from 'lucide-react';
import type { Garment, Outfit, Wear } from '../../db';
import { Button } from '../../ui/Button';
import { cx } from '../../ui/cx';
import { Icon } from '../../ui/Icon';
import { useToast } from '../../ui/Toast';
import { describirPrenda } from '../closet/labels';
import { resolver } from './datos';
import { etiquetaDia } from './fechas';
import { EstadoUso, ListaPrendas, Miniatura, TEXTO_ESTADO } from './piezas';
import { apuntar, cambiarEstado, ErrorDiario, prendasDeOutfit, quitar, type Estado } from './registro';
import styles from './HojaDia.module.css';

type Props = {
  fecha: string;
  hoy: string;
  registros: readonly Wear[];
  prendas: ReadonlyMap<string, Garment>;
  outfits: readonly Outfit[];
  onCerrar: () => void;
  onIrACrear: () => void;
};

const FALLO = 'No se ha podido guardar en el diario. Vuelve a intentarlo; si sigue fallando, recarga la app.';

/** Contenido de la hoja de un día: lo ya apuntado y el formulario para apuntar un outfit guardado. */
export function HojaDia({ fecha, hoy, registros, prendas, outfits, onCerrar, onIrACrear }: Props) {
  const toast = useToast();
  const id = useId();
  const futuro = fecha > hoy;
  const largo = etiquetaDia(fecha).largo;
  const [estado, setEstado] = useState<Estado>(futuro ? 'planeado' : 'puesto');
  const [outfitId, setOutfitId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const existentes = new Set(prendas.keys());
  const usables = outfits
    .map((o) => ({ outfit: o, prendas: resolver(prendasDeOutfit(o, existentes), prendas) }))
    .filter((x) => x.prendas.length > 0);

  async function ejecutar(accion: () => Promise<string>) {
    setOcupado(true);
    setError('');
    try {
      toast.ok(await accion());
      onCerrar();
    } catch (e) {
      setError(e instanceof ErrorDiario ? e.message : FALLO);
    } finally {
      setOcupado(false);
    }
  }

  function guardar() {
    if (!outfitId) {
      setError('Elige un outfit de la lista para apuntarlo.');
      return;
    }
    void ejecutar(async () => {
      const r = await apuntar({ fecha, outfitId, estado }, hoy);
      return r === 'igual' ? `Ya estaba apuntado como ${TEXTO_ESTADO[estado]}.` : `Apuntado el ${largo}: ${TEXTO_ESTADO[estado]}.`;
    });
  }

  return (
    <>
      {registros.length > 0 && (
        <section className={styles.bloque} aria-labelledby={`${id}-apuntado`}>
          <h3 id={`${id}-apuntado`} className={styles.subtitulo}>
            Apuntado
          </h3>
          <ul className={styles.apuntes}>
            {registros.map((w) => {
              const ps = resolver(w.garmentIds, prendas);
              return (
                <li key={w.id} className={styles.apunte}>
                  <Miniatura prendas={ps} />
                  <div className={styles.detalle}>
                    <EstadoUso estado={w.status} />
                    <ListaPrendas prendas={ps} />
                    <div className={styles.acciones}>
                      {w.status === 'planeado' && !futuro && (
                        <Button
                          icon={CircleCheck}
                          disabled={ocupado}
                          onClick={() =>
                            void ejecutar(async () => {
                              await cambiarEstado(w.id!, 'puesto', hoy);
                              return `Marcado como ${TEXTO_ESTADO.puesto}.`;
                            })
                          }
                        >
                          Me lo puse
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        icon={Trash2}
                        disabled={ocupado}
                        onClick={() =>
                          void ejecutar(async () => {
                            await quitar(w.id!);
                            return 'Quitado del diario.';
                          })
                        }
                      >
                        Quitar
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className={styles.bloque} aria-labelledby={`${id}-nuevo`}>
        <h3 id={`${id}-nuevo`} className={styles.subtitulo}>
          {registros.length > 0 ? 'Apuntar otro outfit' : 'Apuntar un outfit'}
        </h3>

        {futuro ? (
          <p className={styles.nota}>
            <Icon icon={CalendarClock} size={20} />
            <span>Este día aún no ha llegado: se apunta como Planeado.</span>
          </p>
        ) : (
          <fieldset className={styles.campo}>
            <legend className={styles.legend}>Cómo fue</legend>
            <div className={styles.estados}>
              {(['puesto', 'planeado'] as const).map((e) => (
                <label key={e} className={cx(styles.opcion, styles.opcionEstado, estado === e && styles.elegida)}>
                  <input
                    type="radio"
                    className="visually-hidden"
                    name={`${id}-estado`}
                    value={e}
                    checked={estado === e}
                    onChange={() => setEstado(e)}
                  />
                  <Icon icon={e === 'puesto' ? CircleCheck : CalendarClock} size={20} />
                  <span>{TEXTO_ESTADO[e]}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <fieldset className={styles.campo}>
          <legend className={styles.legend}>Outfit</legend>
          {usables.length === 0 ? (
            <div className={styles.sinOutfits}>
              <p>Aún no tienes outfits guardados. Crea uno en Crear y vuelve para apuntarlo.</p>
              <Button onClick={onIrACrear}>Ir a Crear</Button>
            </div>
          ) : (
            <ul className={styles.outfits}>
              {usables.map(({ outfit, prendas: ps }) => {
                const elegido = outfitId === outfit.id;
                return (
                  <li key={outfit.id}>
                    <label className={cx(styles.opcion, styles.opcionOutfit, elegido && styles.elegida)}>
                      <input
                        type="radio"
                        className="visually-hidden"
                        name={`${id}-outfit`}
                        value={outfit.id}
                        checked={elegido}
                        onChange={() => {
                          setOutfitId(outfit.id);
                          setError('');
                        }}
                      />
                      <Miniatura prendas={ps} />
                      <span className={styles.lineas}>
                        {/* Los espacios separan las líneas en el nombre accesible de la opción. */}
                        {ps.slice(0, 4).map((g) => (
                          <span key={g.id}>{describirPrenda(g)} </span>
                        ))}
                        {ps.length > 4 && <span>y {ps.length - 4} más </span>}
                        {outfit.favorite && (
                          <span className={styles.favorito}>
                            <Icon icon={Star} size={20} />
                            <span>Favorito</span>
                          </span>
                        )}
                      </span>
                      <span className={styles.check}>{elegido && <Icon icon={Check} size={20} />}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </fieldset>

        {error && (
          <p role="alert" className={styles.error}>
            <Icon icon={CircleAlert} size={20} />
            <span>{error}</span>
          </p>
        )}

        {usables.length > 0 && (
          <Button variant="primary" size="lg" block disabled={ocupado} onClick={guardar}>
            Guardar en el diario
          </Button>
        )}
      </section>
    </>
  );
}
