import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import { CircleCheck, FileUp, ShieldAlert, ShieldCheck, TriangleAlert, Upload } from 'lucide-react';
import {
  estadoPersistencia,
  hacerCopia,
  importarCopia,
  useEstadoCopia,
  type ModoImportar,
  type Persistencia,
} from '../../backup/almacen';
import { DIAS_ENTRE_COPIAS } from '../../backup/recordatorio';
import { leerCopia, resumen } from '../../backup/copia';
import type { CopiaArchivo } from '../../backup/format';
import { pedirAlmacenamientoPersistente } from '../../db';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { useToast } from '../../ui/Toast';
import styles from './BackupSection.module.css';

const fechaLarga = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });

const haceDias = (dias: number) => (dias === 0 ? 'hoy' : dias === 1 ? 'ayer' : `hace ${dias} días`);

export function BackupSection() {
  const toast = useToast();
  const estado = useEstadoCopia();
  const [persistencia, setPersistencia] = useState<Persistencia>('desconocido');
  const [trabajando, setTrabajando] = useState(false);
  const [errorImportar, setErrorImportar] = useState('');
  const [errorCopia, setErrorCopia] = useState('');
  const [pendiente, setPendiente] = useState<CopiaArchivo | null>(null);
  const [modo, setModo] = useState<ModoImportar>('fusionar');
  const [entiendo, setEntiendo] = useState(false);
  const archivo = useRef<HTMLInputElement>(null);
  const idModo = useId();
  const necesitaAviso = estado ? estado.tipo !== 'al-dia' : false;

  useEffect(() => {
    void estadoPersistencia().then(setPersistencia);
  }, []);

  async function copiar() {
    setErrorCopia('');
    setTrabajando(true);
    try {
      const resultado = await hacerCopia();
      if (resultado === 'descargada') toast.ok('Copia guardada en tus descargas.');
      if (resultado === 'compartida') toast.ok('Copia guardada. Guárdala en un sitio seguro.');
      setPersistencia(await estadoPersistencia());
    } catch {
      setErrorCopia('No se pudo hacer la copia. Comprueba que te queda espacio en el móvil e inténtalo otra vez.');
    } finally {
      setTrabajando(false);
    }
  }

  async function elegirArchivo(e: ChangeEvent<HTMLInputElement>) {
    const fichero = e.target.files?.[0];
    e.target.value = '';
    if (!fichero) return;
    setErrorImportar('');
    const lectura = leerCopia(await fichero.text());
    if (!lectura.ok) {
      setErrorImportar(lectura.mensaje);
      return;
    }
    setModo('fusionar');
    setEntiendo(false);
    setPendiente(lectura.copia);
  }

  async function importar() {
    if (!pendiente) return;
    setTrabajando(true);
    try {
      const r = await importarCopia(pendiente, modo);
      setPendiente(null);
      toast.ok(
        modo === 'reemplazar'
          ? `Listo: ahora tienes ${r.prendas} prendas y ${r.outfits} outfits de la copia.`
          : `Listo: añadidas ${r.prendas} prendas y ${r.outfits} outfits. ${r.omitidas} ya los tenías.`,
      );
    } catch {
      setPendiente(null);
      setErrorImportar('No se pudo importar y no he cambiado nada de lo que tenías. Inténtalo otra vez.');
    } finally {
      setTrabajando(false);
    }
  }

  async function protegerDatos() {
    await pedirAlmacenamientoPersistente();
    setPersistencia(await estadoPersistencia());
  }

  const resumenPendiente = pendiente ? resumen(pendiente) : null;

  return (
    <Card as="section" aria-labelledby="ajustes-copia">
      <h2 id="ajustes-copia">Copia de seguridad</h2>
      <p className={styles.text}>
        Tus fotos y outfits solo están en este móvil. Si cambias de teléfono o Chrome limpia sus datos, se pierden. Una copia
        los guarda en un archivo.
      </p>

      {estado && (
        <p className={necesitaAviso ? styles.aviso : styles.estado} role={necesitaAviso ? 'status' : undefined}>
          <Icon icon={necesitaAviso ? TriangleAlert : CircleCheck} size={20} />
          <span>
            {estado.tipo === 'nunca' && (
              <>
                <strong>Todavía no has hecho ninguna copia.</strong> Hazla ahora y quédate tranquila.
              </>
            )}
            {estado.tipo === 'vieja' && (
              <>
                <strong>Toca hacer una copia nueva.</strong> La última fue el {fechaLarga(estado.fecha)} ({haceDias(estado.dias)}) y
                lo ideal es una cada {DIAS_ENTRE_COPIAS} días.
              </>
            )}
            {estado.tipo === 'al-dia' && (
              <>
                Última copia: <strong>{fechaLarga(estado.fecha)}</strong> ({haceDias(estado.dias)}).
              </>
            )}
          </span>
        </p>
      )}

      <div className={styles.acciones}>
        <Button variant="primary" icon={Upload} block disabled={trabajando} onClick={() => void copiar()}>
          {estado?.tipo === 'nunca' ? 'Hacer mi primera copia' : 'Hacer una copia ahora'}
        </Button>
        <Button icon={FileUp} block disabled={trabajando} onClick={() => archivo.current?.click()}>
          Importar una copia
        </Button>
        <input
          ref={archivo}
          className="visually-hidden"
          type="file"
          accept="application/json,.json"
          tabIndex={-1}
          aria-label="Archivo de copia de seguridad"
          onChange={(e) => void elegirArchivo(e)}
        />
      </div>

      {errorCopia && (
        <p className={styles.error} role="alert">
          <Icon icon={TriangleAlert} size={20} />
          <span>{errorCopia}</span>
        </p>
      )}
      {errorImportar && (
        <p className={styles.error} role="alert">
          <Icon icon={TriangleAlert} size={20} />
          <span>{errorImportar}</span>
        </p>
      )}

      <div className={styles.persistencia}>
        <h3 className={styles.sub}>Protección del almacenamiento</h3>
        <p className={styles.estado}>
          <Icon icon={persistencia === 'si' ? ShieldCheck : ShieldAlert} size={20} />
          <span>
            {persistencia === 'si' && 'Protegido: Chrome no borrará tus datos por su cuenta.'}
            {persistencia === 'no' && 'Sin protección: si el móvil va justo de espacio, Chrome podría borrar tus datos.'}
            {persistencia === 'desconocido' && 'Este navegador no dice si protege tus datos. Una copia es tu mejor seguro.'}
          </span>
        </p>
        {persistencia === 'no' && (
          <Button block onClick={() => void protegerDatos()}>
            Pedir protección
          </Button>
        )}
      </div>

      <Sheet open={pendiente !== null} onClose={() => setPendiente(null)} title="Importar copia">
        {resumenPendiente && (
          <>
            <p className={styles.text}>
              Esta copia es del <strong>{fechaLarga(resumenPendiente.fecha)}</strong> y trae{' '}
              <strong>{resumenPendiente.prendas} prendas</strong> y <strong>{resumenPendiente.outfits} outfits</strong>.
            </p>
            <fieldset className={styles.campo}>
              <legend className={styles.legend}>¿Qué hacemos con ella?</legend>
              <label className={styles.opcion}>
                <input
                  type="radio"
                  name={idModo}
                  checked={modo === 'fusionar'}
                  onChange={() => setModo('fusionar')}
                />
                <span>
                  <strong>Fusionar</strong>
                  <span className={styles.nota}>Añade lo que te falta y deja lo que ya tienes. Nada se duplica.</span>
                </span>
              </label>
              <label className={styles.opcion}>
                <input
                  type="radio"
                  name={idModo}
                  checked={modo === 'reemplazar'}
                  onChange={() => setModo('reemplazar')}
                />
                <span>
                  <strong>Reemplazar todo</strong>
                  <span className={styles.nota}>Borra lo que tienes ahora y deja solo lo de la copia.</span>
                </span>
              </label>
            </fieldset>
            {modo === 'reemplazar' && (
              <div className={styles.aviso}>
                <Icon icon={TriangleAlert} size={20} />
                <label className={styles.confirmar}>
                  <input type="checkbox" checked={entiendo} onChange={(e) => setEntiendo(e.target.checked)} />
                  <span>Entiendo que se borrará todo lo que tengo ahora en este móvil.</span>
                </label>
              </div>
            )}
            <Button
              variant="primary"
              block
              disabled={trabajando || (modo === 'reemplazar' && !entiendo)}
              onClick={() => void importar()}
            >
              {modo === 'reemplazar' ? 'Reemplazar todo' : 'Fusionar'}
            </Button>
          </>
        )}
      </Sheet>
    </Card>
  );
}
