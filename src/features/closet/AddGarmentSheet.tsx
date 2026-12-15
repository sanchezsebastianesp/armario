import { useId, useRef, useState, type ChangeEvent } from 'react';
import { Camera, ImagePlus, Info } from 'lucide-react';
import { PALETTE } from '../../engine/palette';
import { extractColors, esNeutro } from '../../engine/extractColor';
import { hexToLab, type Lab } from '../../engine/color';
import { comprimirFoto, leerPixeles } from '../../photo/compress';
import { quitarFondo } from '../../photo/removeBg';
import {
  guardarPrenda,
  pedirAlmacenamientoPersistente,
  SLOTS,
  type ColorInfo,
  type Formality,
  type Garment,
  type Slot,
  type Warmth,
} from '../../db';
import { Button } from '../../ui/Button';
import { Chip } from '../../ui/Chip';
import { Icon } from '../../ui/Icon';
import { useObjectUrl } from './useObjectUrl';
import { ABRIGO, FORMALIDAD, SLOT_LABELS, SLOT_SUGERENCIAS, ETIQUETA_LLUVIA, describirPrenda, etiquetasConLluvia, temporadasDesde } from './labels';
import styles from './AddGarmentSheet.module.css';

type Etapa = 'elegir' | 'procesando' | 'confirmar';

type Borrador = {
  id?: string;
  createdAt?: string;
  photo: Blob;
  cutout: Blob | null;
  motivo: 'tiempo' | 'error' | null;
  slot: Slot;
  sub: string;
  candidatos: ColorInfo[];
  activos: string[];
  formality: Formality;
  warmth: Warmth;
  /** Etiqueta de lluvia: solo cuenta en abrigos y chaquetas (el motor mira la prenda de encima). */
  impermeable: boolean;
};

type Props = {
  /** Si se pasa, la hoja edita esa prenda sin cambiar su foto. */
  editar?: Garment;
  onGuardada: (garment: Garment) => void;
};

function borradorDesde(g: Garment): Borrador {
  return {
    id: g.id,
    createdAt: g.createdAt,
    photo: g.photo,
    cutout: g.cutout,
    motivo: null,
    slot: g.slot,
    sub: g.sub,
    candidatos: g.colors,
    activos: g.colors.map((c) => c.name),
    formality: g.formality,
    warmth: g.warmth,
    impermeable: g.tags.some((t) => t.toLowerCase() === ETIQUETA_LLUVIA),
  };
}

function hexDe(nombre: string): string {
  return PALETTE.find((p) => p.name === nombre)?.hex ?? '#FFFFFF';
}

/** Pesos ya normalizados (suman 1, dos decimales). El primero es el color principal. */
function repartir(elegidos: ColorInfo[]): ColorInfo[] {
  const pesos = elegidos.map((c) => c.share || 1 / elegidos.length);
  const total = pesos.reduce((s, v) => s + v, 0);
  const shares = pesos.map((v) => Math.round((v / total) * 100) / 100);
  shares[0] = Math.round((shares[0] + (1 - shares.reduce((s, v) => s + v, 0))) * 100) / 100;
  return elegidos
    .map((c, i) => ({ ...c, share: shares[i] }))
    .sort((a, b) => b.share - a.share);
}

export function AddGarmentSheet({ editar, onGuardada }: Props) {
  const [etapa, setEtapa] = useState<Etapa>(editar ? 'confirmar' : 'elegir');
  const [mensaje, setMensaje] = useState('');
  const [borrador, setBorrador] = useState<Borrador | null>(editar ? borradorDesde(editar) : null);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const camara = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const listaId = useId();
  const vista = useObjectUrl(borrador ? (borrador.cutout ?? borrador.photo) : null);

  async function procesar(archivo: Blob) {
    setError('');
    setEtapa('procesando');
    setMensaje('Preparando la foto…');
    try {
      const foto = await comprimirFoto(archivo);
      setMensaje('Quitando el fondo…');
      const recorte = await quitarFondo(foto, (clave) => {
        if (clave.startsWith('fetch:')) setMensaje('Preparando el recorte, solo la primera vez…');
      });
      const pixeles = await leerPixeles(recorte.cutout ?? foto, 256, recorte.cutout ? undefined : 0.6);
      const { colors } = extractColors(pixeles);
      setBorrador({
        photo: foto,
        cutout: recorte.cutout,
        motivo: recorte.motivo,
        slot: 'top',
        sub: '',
        candidatos: colors,
        activos: colors.map((c) => c.name),
        formality: 3,
        warmth: 3,
        impermeable: false,
      });
      setEtapa('confirmar');
    } catch {
      setError('No pudimos leer esa foto. Prueba con otra.');
      setEtapa('elegir');
    }
  }

  function alElegir(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (archivo) void procesar(archivo);
  }

  function cambiar(parche: Partial<Borrador>) {
    setBorrador((b) => (b ? { ...b, ...parche } : b));
  }

  function alternarColor(nombre: string) {
    if (!borrador) return;
    const activos = borrador.activos.includes(nombre)
      ? borrador.activos.filter((n) => n !== nombre)
      : [...borrador.activos, nombre];
    cambiar({ activos });
  }

  function añadirColor(nombre: string) {
    if (!borrador || !nombre) return;
    const entrada = PALETTE.find((p) => p.name === nombre);
    if (!entrada) return;
    const candidato: ColorInfo = { name: nombre, lab: hexToLab(entrada.hex) as Lab, share: 0 };
    cambiar({ candidatos: [...borrador.candidatos, candidato], activos: [...borrador.activos, nombre] });
  }

  async function guardar() {
    if (!borrador || guardando) return;
    const elegidos = borrador.candidatos.filter((c) => borrador.activos.includes(c.name));
    if (elegidos.length === 0) return;
    setGuardando(true);
    setError('');
    try {
      const colors = repartir(elegidos);
      const principal = colors[0];
      const ahora = new Date().toISOString();
      const garment: Garment = {
        id: borrador.id ?? crypto.randomUUID(),
        slot: borrador.slot,
        sub: borrador.sub.trim() || SLOT_LABELS[borrador.slot].toLowerCase(),
        photo: borrador.photo,
        cutout: borrador.cutout,
        colors,
        neutral: esNeutro(principal.name, principal.lab),
        pattern: 'liso',
        patternScale: 1,
        formality: borrador.formality,
        warmth: borrador.warmth,
        seasons: temporadasDesde(borrador.warmth, borrador.slot),
        volume: editar?.volume ?? 'regular',
        texture: editar?.texture ?? 'lisa',
        tags: etiquetasConLluvia(editar?.tags ?? [], borrador.slot === 'outer' && borrador.impermeable),
        favorite: editar?.favorite ?? false,
        tagStatus: 'manual',
        wears: editar?.wears ?? 0,
        createdAt: borrador.createdAt ?? ahora,
      };
      if (editar?.lastWorn) garment.lastWorn = editar.lastWorn;
      await pedirAlmacenamientoPersistente();
      await guardarPrenda(garment);
      onGuardada(garment);
    } catch {
      setError('No se pudo guardar. Libera espacio del móvil e inténtalo otra vez.');
    } finally {
      setGuardando(false);
    }
  }

  if (etapa === 'elegir') {
    return (
      <div className={styles.stack}>
        <p className={styles.texto}>
          Haz una foto de la prenda sobre un fondo liso, o elige una que ya tengas en el móvil.
        </p>
        <Button variant="primary" size="lg" block icon={Camera} onClick={() => camara.current?.click()}>
          Hacer foto
        </Button>
        <Button block icon={ImagePlus} onClick={() => galeria.current?.click()}>
          Elegir de la galería
        </Button>
        <input
          ref={camara}
          type="file"
          accept="image/*"
          capture="environment"
          aria-label="Hacer foto de la prenda"
          hidden
          onChange={alElegir}
        />
        <input ref={galeria} type="file" accept="image/*" aria-label="Elegir foto de la galería" hidden onChange={alElegir} />
        {error && <p role="alert" className={styles.error}>{error}</p>}
      </div>
    );
  }

  if (etapa === 'procesando' || !borrador) {
    return (
      <p role="status" aria-live="polite" className={styles.estado}>
        {mensaje}
      </p>
    );
  }

  const elegidos = borrador.activos.length;
  const descripcion = describirPrenda({ sub: borrador.sub, slot: borrador.slot, colors: borrador.candidatos.filter((c) => borrador.activos.includes(c.name)) });

  return (
    <div className={styles.stack}>
      {vista && <img src={vista} alt={`Vista previa: ${descripcion}`} className={styles.preview} />}

      {borrador.motivo && (
        <p role="status" className={styles.aviso}>
          <Icon icon={Info} size={20} />
          <span>
            {borrador.motivo === 'tiempo'
              ? 'Tardó demasiado en quitar el fondo: guardamos la foto tal cual.'
              : 'No pudimos quitar el fondo: guardamos la foto tal cual.'}
          </span>
        </p>
      )}

      <fieldset className={styles.campo}>
        <legend className={styles.legend}>Tipo de prenda</legend>
        <div className={styles.chips}>
          {SLOTS.map((s) => (
            <Chip key={s} selected={borrador.slot === s} onClick={() => cambiar({ slot: s })}>
              {SLOT_LABELS[s]}
            </Chip>
          ))}
        </div>
      </fieldset>

      <label className={styles.campo}>
        <span className={styles.legend}>Qué es (opcional)</span>
        <input
          className={styles.input}
          type="text"
          list={listaId}
          value={borrador.sub}
          placeholder={SLOT_LABELS[borrador.slot].toLowerCase()}
          onChange={(e) => cambiar({ sub: e.target.value })}
        />
        <datalist id={listaId}>
          {SLOT_SUGERENCIAS[borrador.slot].map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </label>

      <fieldset className={styles.campo}>
        <legend className={styles.legend}>Colores</legend>
        <div className={styles.chips}>
          {borrador.candidatos.map((c) => (
            <Chip key={c.name} selected={borrador.activos.includes(c.name)} onClick={() => alternarColor(c.name)}>
              <span className={styles.muestra} style={{ background: hexDe(c.name) }} aria-hidden="true" />
              {c.share > 0 ? `${c.name} ${Math.round(c.share * 100)} %` : c.name}
            </Chip>
          ))}
        </div>
        <select
          className={styles.input}
          aria-label="Añadir otro color"
          value=""
          onChange={(e) => añadirColor(e.target.value)}
        >
          <option value="">Añadir otro color…</option>
          {PALETTE.filter((p) => !borrador.candidatos.some((c) => c.name === p.name)).map((p) => (
            <option key={p.name} value={p.name}>
              {p.name}
            </option>
          ))}
        </select>
        {elegidos === 0 && <p className={styles.error}>Elige al menos un color.</p>}
      </fieldset>

      <fieldset className={styles.campo}>
        <legend className={styles.legend}>Formalidad</legend>
        <div className={styles.chips}>
          {FORMALIDAD.map((f) => (
            <Chip key={f.label} selected={borrador.formality === f.value} onClick={() => cambiar({ formality: f.value })}>
              {f.label}
            </Chip>
          ))}
        </div>
      </fieldset>

      <fieldset className={styles.campo}>
        <legend className={styles.legend}>Abrigo</legend>
        <div className={styles.chips}>
          {ABRIGO.map((a) => (
            <Chip key={a.label} selected={borrador.warmth === a.value} onClick={() => cambiar({ warmth: a.value })}>
              {a.label}
            </Chip>
          ))}
        </div>
      </fieldset>

      {borrador.slot === 'outer' && (
        <fieldset className={styles.campo}>
          <legend className={styles.legend}>Lluvia</legend>
          <div className={styles.chips}>
            <Chip selected={borrador.impermeable} onClick={() => cambiar({ impermeable: !borrador.impermeable })}>
              Impermeable
            </Chip>
          </div>
          <p className={styles.nota}>Con lluvia, Hoy prefiere las prendas marcadas así.</p>
        </fieldset>
      )}

      {error && <p role="alert" className={styles.error}>{error}</p>}

      <Button variant="primary" size="lg" block disabled={elegidos === 0 || guardando} onClick={() => void guardar()}>
        {guardando ? 'Guardando…' : editar ? 'Guardar cambios' : 'Guardar prenda'}
      </Button>
    </div>
  );
}
