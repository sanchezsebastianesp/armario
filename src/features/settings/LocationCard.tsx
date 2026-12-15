import { useId, useState, type FormEvent } from 'react';
import { MapPin, Search, Trash2 } from 'lucide-react';
import { AJUSTE_TIEMPO, AJUSTE_UBICACION, borrarAjuste, guardarAjuste, useAjuste } from '../../db/settings';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Icon } from '../../ui/Icon';
import { useToast } from '../../ui/Toast';
import { buscarCiudades, esUbicacion, type Ciudad, type Ubicacion } from '../../weather/openMeteo';
import styles from './LocationCard.module.css';

/**
 * "Ubicación para el tiempo". Se busca una ciudad por su nombre (solo se envía el texto escrito a la
 * API de geocodificación de Open-Meteo) y se guardan latitud, longitud y zona horaria en este móvil.
 */
export function LocationCard() {
  const toast = useToast();
  const campo = useId();
  const guardada = useAjuste<Ubicacion>(AJUSTE_UBICACION);
  const [texto, setTexto] = useState('');
  const [buscando, setBuscando] = useState(false);
  const [resultados, setResultados] = useState<Ciudad[] | null>(null);
  const [aviso, setAviso] = useState('');
  const actual = guardada && esUbicacion(guardada) ? guardada : null;

  async function buscar(e: FormEvent) {
    e.preventDefault();
    setAviso('');
    setResultados(null);
    if (texto.trim().length < 2) {
      setAviso('Escribe al menos dos letras del nombre de la ciudad.');
      return;
    }
    setBuscando(true);
    try {
      const r = await buscarCiudades(texto);
      setResultados(r);
      setAviso(
        r.length === 0
          ? `No encuentro «${texto.trim()}». Prueba con otro nombre o sin acentos.`
          : `${r.length === 1 ? '1 ciudad encontrada' : `${r.length} ciudades encontradas`}. Elige una de la lista.`,
      );
    } catch (err) {
      setAviso(err instanceof Error ? err.message : 'No he podido buscar la ciudad.');
    } finally {
      setBuscando(false);
    }
  }

  async function elegir(c: Ciudad) {
    const { detalle: _detalle, ...ubicacion } = c;
    void _detalle;
    await guardarAjuste(AJUSTE_UBICACION, ubicacion);
    await borrarAjuste(AJUSTE_TIEMPO);
    setResultados(null);
    setTexto('');
    setAviso('');
    toast.ok(`Ubicación guardada: ${c.nombre}.`);
  }

  async function quitar() {
    await borrarAjuste(AJUSTE_UBICACION);
    await borrarAjuste(AJUSTE_TIEMPO);
    toast.ok('Ubicación quitada. Hoy funcionará sin el tiempo.');
  }

  return (
    <Card as="section" aria-labelledby="ajustes-ubicacion">
      <h2 id="ajustes-ubicacion">Ubicación para el tiempo</h2>
      <p className={styles.texto}>
        Sirve para que las propuestas de Hoy tengan en cuenta el frío, el calor y la lluvia. Se guarda solo en este móvil.
      </p>

      <p className={styles.actual} role="status">
        <Icon icon={MapPin} size={20} />
        <span>{actual ? `Ciudad elegida: ${actual.nombre}` : 'Todavía no has elegido ciudad'}</span>
      </p>
      {actual && (
        <Button variant="ghost" icon={Trash2} onClick={quitar}>
          Quitar ubicación
        </Button>
      )}

      <form className={styles.form} onSubmit={buscar}>
        <label htmlFor={campo} className={styles.etiqueta}>
          {actual ? 'Cambiar de ciudad' : 'Busca tu ciudad'}
        </label>
        <div className={styles.fila}>
          <input
            id={campo}
            className={styles.campo}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Nombre de la ciudad"
          />
          <Button type="submit" variant="secondary" icon={Search} disabled={buscando}>
            {buscando ? 'Buscando…' : 'Buscar'}
          </Button>
        </div>
      </form>

      <p className={styles.aviso} role="status">
        {aviso}
      </p>

      {resultados && resultados.length > 0 && (
        <ul className={styles.lista} aria-label="Ciudades encontradas">
          {resultados.map((c) => (
            <li key={`${c.latitude},${c.longitude}`}>
              <button type="button" className={styles.opcion} onClick={() => elegir(c)}>
                <span className={styles.nombre}>{c.nombre}</span>
                {c.detalle && <span className={styles.detalle}>{c.detalle}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className={styles.privacidad}>
        Al buscar se envía a Open-Meteo solo el nombre que escribes. Para el tiempo se le envían las coordenadas de la ciudad elegida.
      </p>
    </Card>
  );
}
