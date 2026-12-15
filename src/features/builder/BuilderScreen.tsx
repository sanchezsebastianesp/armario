import { useEffect, useId, useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import {
  Check,
  CircleCheck,
  Download,
  Eraser,
  Eye,
  Info,
  Plus,
  Puzzle,
  Save,
  Share2,
  Star,
  TriangleAlert,
  X,
  type LucideIcon,
} from 'lucide-react';
import { navigate } from '../../app/router';
import { APP_NAME } from '../../app/routes';
import { Screen } from '../../app/Screen';
import { SLOTS, useGarments, type Garment, type Slot } from '../../db';
import { Button } from '../../ui/Button';
import { cx } from '../../ui/cx';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { useToast } from '../../ui/Toast';
import { describirPrenda } from '../closet/labels';
import { useObjectUrl } from '../closet/useObjectUrl';
import { ayudaDeColor, type Consejo, type TonoConsejo } from './ayudaColor';
import { actualizarBorrador, BORRADOR_VACIO, firma, hayCambios, useBorrador } from './borrador';
import {
  archivoPng,
  compartirArchivo,
  crearCollagePng,
  descargarArchivo,
  nombreArchivo,
  puedeCompartir,
} from './compartir';
import { completarHuecos, guardarOutfit, hoyIso, useEtiquetasUsadas } from './guardar';
import {
  anadirEtiqueta,
  colocar,
  contarPrendas,
  enumerar,
  etiquetaHueco,
  hueco,
  huecosVacios,
  huecosVisibles,
  limpiar,
  MAX_ETIQUETA,
  ocupante,
  quitar,
  type Hueco,
  type HuecoId,
  type Items,
} from './huecos';
import { Silhouette } from './silhouettes';
import styles from './BuilderScreen.module.css';

type Hoja = { tipo: 'hueco'; id: HuecoId } | { tipo: 'compartir' } | { tipo: 'vaciar' } | null;

const GRUPOS: Partial<Record<Slot, string>> = { bottom: 'Abajo', onepiece: 'Vestidos y monos' };

const NOMBRE_HUECO: Record<Slot, string> = {
  top: 'arriba',
  bottom: 'abajo',
  onepiece: 'vestido o mono',
  outer: 'abrigo',
  shoes: 'calzado',
  bag: 'bolso',
  acc: 'accesorio',
};

const ICONO_TONO: Record<TonoConsejo, LucideIcon> = { ok: CircleCheck, aviso: TriangleAlert, info: Info };
const CLASE_TONO: Record<TonoConsejo, string> = { ok: styles.tonoOk, aviso: styles.tonoAviso, info: styles.tonoInfo };

function FotoPrenda({ garment, className }: { garment: Garment; className: string }) {
  const url = useObjectUrl(garment.cutout ?? garment.photo);
  return url ? <img src={url} alt="" className={className} /> : null;
}

function Celda({
  h,
  items,
  garment,
  orden,
  onAbrir,
  onQuitar,
}: {
  h: Hueco;
  items: Items;
  garment: Garment | undefined;
  orden: number;
  onAbrir: () => void;
  onQuitar: () => void;
}) {
  const etiqueta = etiquetaHueco(h, items);
  const ancha = h.id === 'abajo' && !!items.onepiece;
  const nombre = garment ? describirPrenda(garment) : 'Vacío';
  return (
    <li className={cx(styles.celda, ancha && styles.ancha)} style={{ '--i': orden } as CSSProperties}>
      <button type="button" className={cx(styles.hueco, garment ? styles.lleno : styles.libre)} onClick={onAbrir}>
        <span className={styles.marco}>
          {garment ? <FotoPrenda garment={garment} className={styles.foto} /> : <Silhouette slot={h.id} />}
        </span>
        {/* El nombre accesible sale del texto visible: «Arriba: camiseta · rojo» (el «:» lo pone el CSS). */}
        <span className={styles.etiqueta}>{etiqueta}</span>
        <span className={styles.nombre}>{nombre}</span>
      </button>
      {garment && (
        <button type="button" className={styles.quitar} aria-label={`Quitar ${nombre}`} onClick={onQuitar}>
          <span className={styles.circulo}>
            <Icon icon={X} size={20} />
          </span>
        </button>
      )}
    </li>
  );
}

function ElegirPrenda({
  h,
  items,
  garments,
  onElegir,
  onQuitar,
}: {
  h: Hueco;
  items: Items;
  garments: Garment[];
  onElegir: (g: Garment) => void;
  onQuitar: () => void;
}) {
  const actual = ocupante(items, h);
  const grupos = h.slots
    .map((slot) => ({ slot, prendas: garments.filter((g) => g.slot === slot) }))
    .filter((g) => g.prendas.length > 0);

  if (grupos.length === 0) {
    return (
      <>
        <p className={styles.texto}>Aún no tienes prendas de esta categoría.</p>
        <Button variant="primary" size="lg" block onClick={() => navigate('armario')}>
          Ir al armario
        </Button>
      </>
    );
  }

  return (
    <>
      {grupos.map(({ slot, prendas }) => (
        <section key={slot} className={styles.grupo} aria-label={grupos.length > 1 ? GRUPOS[slot] : undefined}>
          {grupos.length > 1 && <h3 className={styles.h3}>{GRUPOS[slot]}</h3>}
          <ul className={styles.opciones}>
            {prendas.map((g) => {
              const elegida = actual?.id === g.id;
              return (
                <li key={g.id}>
                  <button
                    type="button"
                    className={cx(styles.opcion, elegida && styles.elegida)}
                    aria-current={elegida ? 'true' : undefined}
                    onClick={() => onElegir(g)}
                  >
                    <span className={styles.opcionMarco}>
                      <FotoPrenda garment={g} className={styles.foto} />
                    </span>
                    <span className={styles.opcionNombre}>{describirPrenda(g)}</span>
                    {elegida && (
                      <span className={styles.marca}>
                        <Icon icon={Check} size={20} />
                        Elegida
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {actual && (
        <Button block icon={X} onClick={onQuitar}>
          Quitar del outfit
        </Button>
      )}
    </>
  );
}

function AyudaColor({ consejos }: { consejos: Consejo[] }) {
  return (
    <section className={styles.seccion} aria-labelledby="crear-colores">
      <h2 id="crear-colores">Colores</h2>
      <ul className={styles.consejos} aria-live="polite">
        {consejos.map((c) => (
          <li key={c.clave} className={cx(styles.consejo, CLASE_TONO[c.tono])}>
            <Icon icon={c.clave.startsWith('confundibles') ? Eye : ICONO_TONO[c.tono]} size={20} />
            <span>{c.texto}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Etiquetas({ tags, onCambiar }: { tags: string[]; onCambiar: (tags: string[], anuncio: string) => void }) {
  const [texto, setTexto] = useState('');
  const [error, setError] = useState<string | null>(null);
  const usadas = useEtiquetasUsadas();
  const listaId = useId();

  function enviar(e: FormEvent) {
    e.preventDefault();
    const r = anadirEtiqueta(tags, texto);
    setError(r.error);
    if (r.error) return;
    onCambiar(r.tags, `Etiqueta añadida: ${r.tags[r.tags.length - 1]}.`);
    setTexto('');
  }

  return (
    <section className={styles.seccion} aria-labelledby="crear-etiquetas">
      <h2 id="crear-etiquetas">Etiquetas</h2>
      {tags.length > 0 ? (
        <ul className={styles.pastillas} aria-label="Etiquetas del outfit">
          {tags.map((t) => (
            <li key={t}>
              <button
                type="button"
                className={styles.pastilla}
                aria-label={`Quitar la etiqueta ${t}`}
                onClick={() => onCambiar(tags.filter((x) => x !== t), `Etiqueta quitada: ${t}.`)}
              >
                <span>{t}</span>
                <Icon icon={X} size={20} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.nota}>Sin etiquetas todavía. Por ejemplo: oficina, cena o viaje.</p>
      )}
      <form className={styles.nuevaEtiqueta} onSubmit={enviar}>
        <label className={styles.campo}>
          <span className={styles.legend}>Nueva etiqueta</span>
          <input
            className={styles.input}
            type="text"
            value={texto}
            maxLength={MAX_ETIQUETA}
            list={listaId}
            autoCapitalize="none"
            enterKeyHint="done"
            onChange={(e) => {
              setTexto(e.target.value);
              setError(null);
            }}
          />
          <datalist id={listaId}>
            {usadas
              .filter((u) => !tags.includes(u))
              .map((u) => (
                <option key={u} value={u} />
              ))}
          </datalist>
        </label>
        <Button type="submit" icon={Plus}>
          Añadir
        </Button>
      </form>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </section>
  );
}

function CompartirHoja({ prendas, tags, onHecho }: { prendas: Garment[]; tags: string[]; onHecho: (texto: string) => void }) {
  const [archivo, setArchivo] = useState<File | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);
  const url = useObjectUrl(archivo);

  useEffect(() => {
    let vivo = true;
    const fecha = new Date();
    crearCollagePng(prendas, tags, fecha, APP_NAME)
      .then((png) => vivo && setArchivo(archivoPng(png, nombreArchivo(fecha))))
      .catch(() => vivo && setFallo('No se pudo preparar la imagen. Vuelve a intentarlo.'));
    return () => {
      vivo = false;
    };
    // La imagen se prepara al abrir la hoja (y al reintentar): el outfit no cambia mientras está abierta.
  }, [intento]);

  const descripcion = `Collage del outfit: ${enumerar(prendas.map(describirPrenda))}`;

  if (!archivo) {
    if (fallo) {
      return (
        <>
          <p role="alert" className={styles.error}>
            {fallo}
          </p>
          <Button
            block
            onClick={() => {
              setFallo(null);
              setIntento((n) => n + 1);
            }}
          >
            Reintentar
          </Button>
        </>
      );
    }
    return (
      <p role="status" className={styles.preparando}>
        Preparando la imagen…
      </p>
    );
  }

  const compartible = puedeCompartir(archivo);

  async function compartir(f: File) {
    setFallo(null);
    try {
      if ((await compartirArchivo(f)) === 'compartido') onHecho('Imagen compartida.');
    } catch {
      setFallo('No se pudo compartir la imagen. Descárgala y envíala desde la galería.');
    }
  }

  function descargar(f: File) {
    descargarArchivo(f);
    onHecho('Imagen descargada.');
  }

  return (
    <>
      {url && <img src={url} alt={descripcion} className={styles.collage} width={1080} height={1350} />}
      {fallo && (
        <p role="alert" className={styles.error}>
          {fallo}
        </p>
      )}
      {compartible ? (
        <>
          <Button variant="primary" size="lg" block icon={Share2} onClick={() => void compartir(archivo)}>
            Compartir imagen
          </Button>
          <Button block icon={Download} onClick={() => descargar(archivo)}>
            Descargar imagen
          </Button>
        </>
      ) : (
        <>
          <p className={styles.nota}>Este navegador no permite compartir la imagen directamente: descárgala y envíala desde la galería.</p>
          <Button variant="primary" size="lg" block icon={Download} onClick={() => descargar(archivo)}>
            Descargar imagen
          </Button>
        </>
      )}
    </>
  );
}

export function BuilderScreen() {
  const garments = useGarments();
  const borrador = useBorrador();
  const toast = useToast();
  const [hoja, setHoja] = useState<Hoja>(null);
  const [anuncio, setAnuncio] = useState('');
  const [avisoMotor, setAvisoMotor] = useState<string | null>(null);
  const [completando, setCompletando] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const porId = useMemo(() => new Map((garments ?? []).map((g) => [g.id, g])), [garments]);
  // Las prendas borradas en Armario desaparecen de los huecos.
  const items = useMemo(
    () => (garments ? limpiar(borrador.items, (slot, id) => porId.get(id)?.slot === slot) : borrador.items),
    [garments, borrador.items, porId],
  );
  useEffect(() => {
    if (garments && firma({ ...borrador, items }) !== firma(borrador)) actualizarBorrador((b) => ({ ...b, items }));
  }, [garments, items, borrador]);

  const elegidas = useMemo(
    () => SLOTS.flatMap((s) => (items[s] && porId.get(items[s]) ? [porId.get(items[s]) as Garment] : [])),
    [items, porId],
  );
  const consejos = useMemo(() => ayudaDeColor(elegidas, hoyIso()), [elegidas]);

  if (garments === undefined) return <Screen title="Crear">{null}</Screen>;

  const n = contarPrendas(items);
  const vacios = huecosVacios(items);
  const cambios = hayCambios({ ...borrador, items });
  const guardadoSinCambios = borrador.guardadoId !== null && !cambios;
  const hayAlgo = n > 0 || borrador.tags.length > 0;
  const huecoAbierto = hoja?.tipo === 'hueco' ? hueco(hoja.id) : null;
  const cerrar = () => setHoja(null);

  /** `texto` se anuncia a lectores de pantalla; vacío si ya lo anuncia un toast. */
  function cambiarItems(nuevos: Items, texto: string) {
    actualizarBorrador((b) => ({ ...b, items: nuevos }));
    setAvisoMotor(null);
    setAnuncio(texto);
  }

  function elegir(h: Hueco, g: Garment) {
    cerrar();
    if (ocupante(items, h)?.id === g.id) return;
    const nuevos = colocar(items, g.slot, g.id);
    cambiarItems(nuevos, `${etiquetaHueco(h, nuevos)}: ${describirPrenda(g)}.`);
  }

  function quitarDe(h: Hueco) {
    const g = porId.get(ocupante(items, h)?.id ?? '');
    cambiarItems(quitar(items, h), g ? `Quitado del outfit: ${describirPrenda(g)}.` : 'Hueco vaciado.');
  }

  async function completar() {
    if (!garments) return;
    setCompletando(true);
    setAvisoMotor(null);
    // Deja pintar «Completando…» antes de que el motor ocupe el hilo.
    await new Promise((r) => window.setTimeout(r, 0));
    try {
      const r = await completarHuecos(garments, items);
      if ('error' in r) {
        setAvisoMotor(`${r.error} Puedes elegir las prendas a mano tocando cada hueco.`);
      } else if (r.anadidos.length === 0) {
        toast.info('No hay prendas que encajen en los huecos vacíos.');
      } else {
        cambiarItems(r.items, '');
        toast.ok(`Completado: ${enumerar(r.anadidos.map((s) => NOMBRE_HUECO[s]))}.`);
      }
    } catch {
      setAvisoMotor('No se pudo completar el outfit. Inténtalo otra vez o elige las prendas a mano.');
    } finally {
      setCompletando(false);
    }
  }

  async function guardar() {
    setGuardando(true);
    const primeraVez = borrador.guardadoId === null;
    try {
      const nuevo = await guardarOutfit({ ...borrador, items });
      actualizarBorrador((b) => ({ ...b, guardadoId: nuevo.guardadoId, guardadoFirma: nuevo.guardadoFirma }));
      toast.ok(primeraVez ? 'Outfit guardado.' : 'Cambios guardados.');
    } catch {
      toast.error('No se pudo guardar el outfit. Libera espacio del móvil e inténtalo otra vez.');
    } finally {
      setGuardando(false);
    }
  }

  function vaciar() {
    actualizarBorrador(() => BORRADOR_VACIO);
    setAvisoMotor(null);
    cerrar();
    setAnuncio('Outfit vaciado. Puedes montar otro.');
  }

  const tituloHoja =
    hoja?.tipo === 'hueco' && huecoAbierto
      ? huecoAbierto.label
      : hoja?.tipo === 'compartir'
        ? 'Compartir outfit'
        : hoja?.tipo === 'vaciar'
          ? '¿Vaciar el outfit?'
          : '';

  return (
    <Screen title="Crear">
      <div className="visually-hidden" role="status" aria-live="polite">
        {anuncio}
      </div>

      {garments.length === 0 && (
        <div className={styles.aviso}>
          <Icon icon={Info} size={20} />
          <p>Tu armario está vacío: añade prendas para montar outfits.</p>
        </div>
      )}

      <section aria-labelledby="crear-huecos">
        <h2 id="crear-huecos" className="visually-hidden">
          Huecos del outfit
        </h2>
        <ul className={styles.grid}>
          {huecosVisibles(items).map((h, i) => {
            const o = ocupante(items, h);
            return (
              <Celda
                key={h.id}
                h={h}
                items={items}
                garment={o ? porId.get(o.id) : undefined}
                orden={i}
                onAbrir={() => setHoja({ tipo: 'hueco', id: h.id })}
                onQuitar={() => quitarDe(h)}
              />
            );
          })}
        </ul>
      </section>

      <AyudaColor consejos={consejos} />

      <div className={styles.acciones}>
        <Button
          block
          icon={Puzzle}
          disabled={completando || vacios.length === 0 || garments.length === 0}
          onClick={() => void completar()}
        >
          {completando ? 'Completando…' : 'Completar huecos'}
        </Button>
        {avisoMotor && (
          <p role="status" className={styles.aviso}>
            <Icon icon={TriangleAlert} size={20} />
            <span>{avisoMotor}</span>
          </p>
        )}
        <div className={styles.fila}>
          <button
            type="button"
            className={cx(styles.conmutador, borrador.favorite && styles.activo)}
            aria-pressed={borrador.favorite}
            onClick={() => {
              actualizarBorrador((b) => ({ ...b, favorite: !b.favorite }));
              setAnuncio(borrador.favorite ? 'Ya no es favorito.' : 'Marcado como favorito.');
            }}
          >
            <Icon icon={borrador.favorite ? Check : Star} size={20} />
            <span>Favorito</span>
          </button>
          <Button icon={Share2} disabled={n < 2} onClick={() => setHoja({ tipo: 'compartir' })}>
            Compartir
          </Button>
        </div>
        {n < 2 && garments.length > 0 && (
          <p className={styles.nota}>Elige al menos dos prendas para guardar o compartir el outfit.</p>
        )}
        {garments.length === 0 && (
          <Button block onClick={() => navigate('armario')}>
            Ir al armario
          </Button>
        )}
      </div>

      <Etiquetas
        tags={borrador.tags}
        onCambiar={(tags, texto) => {
          actualizarBorrador((b) => ({ ...b, tags }));
          setAnuncio(texto);
        }}
      />

      {hayAlgo && (
        <Button
          variant="ghost"
          block
          icon={Eraser}
          onClick={() => (cambios && n > 0 ? setHoja({ tipo: 'vaciar' }) : vaciar())}
        >
          Vaciar outfit
        </Button>
      )}

      <div className={styles.espacioDock} aria-hidden="true" />
      <div className={styles.dock}>
        <Button
          variant="primary"
          size="lg"
          block
          icon={guardadoSinCambios ? Check : Save}
          disabled={n < 2 || guardando || guardadoSinCambios}
          onClick={() => void guardar()}
        >
          {guardando ? 'Guardando…' : guardadoSinCambios ? 'Guardado' : borrador.guardadoId ? 'Guardar cambios' : 'Guardar outfit'}
        </Button>
      </div>

      <Sheet open={hoja !== null} onClose={cerrar} title={tituloHoja}>
        {huecoAbierto && (
          <ElegirPrenda
            h={huecoAbierto}
            items={items}
            garments={garments}
            onElegir={(g) => elegir(huecoAbierto, g)}
            onQuitar={() => {
              cerrar();
              quitarDe(huecoAbierto);
            }}
          />
        )}
        {hoja?.tipo === 'compartir' && (
          <CompartirHoja
            prendas={elegidas}
            tags={borrador.tags}
            onHecho={(texto) => {
              cerrar();
              toast.ok(texto);
            }}
          />
        )}
        {hoja?.tipo === 'vaciar' && (
          <>
            <p className={styles.texto}>
              Se quitan las prendas de los huecos y las etiquetas. {borrador.guardadoId ? 'Lo que ya has guardado no se borra.' : 'Aún no lo has guardado.'}
            </p>
            <Button block icon={Eraser} onClick={vaciar}>
              Vaciar outfit
            </Button>
            <Button variant="ghost" block onClick={cerrar}>
              Cancelar
            </Button>
          </>
        )}
      </Sheet>
    </Screen>
  );
}
