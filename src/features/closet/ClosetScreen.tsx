import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Ellipsis, Plus, Shirt, Star } from 'lucide-react';
import { Screen } from '../../app/Screen';
import { borrarPrenda, cambiarFavorita, useGarments, type Garment, type Slot, SLOTS } from '../../db';
import { Button } from '../../ui/Button';
import { Chip } from '../../ui/Chip';
import { EmptyState } from '../../ui/EmptyState';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { AddGarmentSheet } from './AddGarmentSheet';
import { describirPrenda, SLOT_LABELS } from './labels';
import { useObjectUrl } from './useObjectUrl';
import styles from './ClosetScreen.module.css';

type Filtro = 'todas' | Slot;
type Hoja =
  | { tipo: 'anadir' }
  | { tipo: 'opciones'; garment: Garment; confirmarBorrado: boolean }
  | { tipo: 'editar'; garment: Garment }
  | null;

const PULSACION_MS = 500;

function GarmentCard({
  garment,
  onOpciones,
}: {
  garment: Garment;
  onOpciones: (garment: Garment) => void;
}) {
  const url = useObjectUrl(garment.cutout ?? garment.photo);
  const timer = useRef<number | undefined>(undefined);
  const texto = describirPrenda(garment);

  function cancelar() {
    window.clearTimeout(timer.current);
  }

  // Pulsación larga = menú. El botón de opciones hace lo mismo sin gesto (PLAN §3.7).
  function alPulsar(e: ReactPointerEvent<HTMLElement>) {
    if (e.pointerType === 'mouse') return;
    cancelar();
    timer.current = window.setTimeout(() => onOpciones(garment), PULSACION_MS);
  }

  return (
    <li className={styles.item}>
      <article
        className={styles.card}
        onPointerDown={alPulsar}
        onPointerUp={cancelar}
        onPointerLeave={cancelar}
        onPointerCancel={cancelar}
      >
        <div className={styles.foto}>
          {url && <img src={url} alt="" className={styles.imagen} />}
          {garment.favorite && (
            <span className={styles.favorita}>
              <Icon icon={Star} size={20} />
              <span>Favorita</span>
            </span>
          )}
        </div>
        <div className={styles.pie}>
          <p className={styles.nombre}>{texto}</p>
          <button
            type="button"
            className={styles.opciones}
            aria-label={`Opciones de ${texto}`}
            onClick={() => onOpciones(garment)}
          >
            <Icon icon={Ellipsis} />
          </button>
        </div>
      </article>
    </li>
  );
}

export function ClosetScreen() {
  const garments = useGarments();
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [hoja, setHoja] = useState<Hoja>(null);
  const [anuncio, setAnuncio] = useState('');

  if (garments === undefined) {
    return <Screen title="Armario">{null}</Screen>;
  }

  const visibles = filtro === 'todas' ? garments : garments.filter((g) => g.slot === filtro);
  const cerrar = () => setHoja(null);

  return (
    <Screen title="Armario">
      <div className="visually-hidden" role="status" aria-live="polite">
        {anuncio}
      </div>

      {garments.length === 0 ? (
        <EmptyState
          icon={Shirt}
          tone="mint"
          title="Tu armario está vacío"
          text="Empieza por lo que más te pones. Con 5 prendas ya te propongo outfits."
        />
      ) : (
        <>
          <div className={styles.filtros} role="group" aria-label="Filtrar por tipo">
            <Chip selected={filtro === 'todas'} onClick={() => setFiltro('todas')}>
              Todas
            </Chip>
            {SLOTS.map((s) => (
              <Chip key={s} selected={filtro === s} onClick={() => setFiltro(s)}>
                {SLOT_LABELS[s]}
              </Chip>
            ))}
          </div>

          {visibles.length === 0 ? (
            <p className={styles.vacio}>No hay prendas de este tipo todavía.</p>
          ) : (
            <ul className={styles.grid} aria-label="Prendas">
              {visibles.map((g) => (
                <GarmentCard key={g.id} garment={g} onOpciones={(garment) => setHoja({ tipo: 'opciones', garment, confirmarBorrado: false })} />
              ))}
            </ul>
          )}
        </>
      )}

      <div className={styles.dock}>
        <Button variant="primary" size="lg" block icon={Plus} onClick={() => setHoja({ tipo: 'anadir' })}>
          Añadir prenda
        </Button>
      </div>

      <Sheet
        open={hoja !== null}
        onClose={cerrar}
        title={
          hoja?.tipo === 'anadir'
            ? 'Añadir prenda'
            : hoja?.tipo === 'editar'
              ? 'Editar prenda'
              : hoja?.tipo === 'opciones'
                ? describirPrenda(hoja.garment)
                : ''
        }
      >
        {hoja?.tipo === 'anadir' && (
          <AddGarmentSheet
            onGuardada={(g) => {
              cerrar();
              setAnuncio(`Prenda guardada: ${describirPrenda(g)}.`);
            }}
          />
        )}

        {hoja?.tipo === 'editar' && (
          <AddGarmentSheet
            key={hoja.garment.id}
            editar={hoja.garment}
            onGuardada={(g) => {
              cerrar();
              setAnuncio(`Cambios guardados: ${describirPrenda(g)}.`);
            }}
          />
        )}

        {hoja?.tipo === 'opciones' && !hoja.confirmarBorrado && (
          <div className={styles.menu}>
            <Button
              block
              icon={Star}
              onClick={async () => {
                await cambiarFavorita(hoja.garment.id, !hoja.garment.favorite);
                setAnuncio(hoja.garment.favorite ? 'Quitada de favoritas.' : 'Marcada como favorita.');
                cerrar();
              }}
            >
              {hoja.garment.favorite ? 'Quitar de favoritas' : 'Marcar como favorita'}
            </Button>
            <Button block onClick={() => setHoja({ tipo: 'editar', garment: hoja.garment })}>
              Editar
            </Button>
            <Button block onClick={() => setHoja({ ...hoja, confirmarBorrado: true })}>
              Eliminar
            </Button>
          </div>
        )}

        {hoja?.tipo === 'opciones' && hoja.confirmarBorrado && (
          <div className={styles.menu}>
            <p className={styles.aviso}>
              ¿Eliminar {describirPrenda(hoja.garment)}? Se borran la foto y el recorte. No se puede deshacer.
            </p>
            <Button
              block
              onClick={async () => {
                const nombre = describirPrenda(hoja.garment);
                await borrarPrenda(hoja.garment.id);
                cerrar();
                setAnuncio(`Prenda eliminada: ${nombre}.`);
              }}
            >
              Eliminar definitivamente
            </Button>
            <Button variant="ghost" block onClick={() => setHoja({ ...hoja, confirmarBorrado: false })}>
              Cancelar
            </Button>
          </div>
        )}
      </Sheet>
    </Screen>
  );
}
