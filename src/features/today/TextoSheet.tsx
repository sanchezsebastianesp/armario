import { useId, useState, type FormEvent } from 'react';
import { Search } from 'lucide-react';
import { parsearTexto } from '../../engine';
import { Button } from '../../ui/Button';
import { Sheet } from '../../ui/Sheet';
import type { Modo } from './session';
import styles from './TextoSheet.module.css';

type Props = { open: boolean; onClose: () => void; onAplicar: (modo: Extract<Modo, { tipo: 'texto' }>) => void };

/** Hoja "Describe lo que quieres": texto libre → restricciones con el parser de palabras clave del motor. */
export function TextoSheet({ open, onClose, onAplicar }: Props) {
  const campo = useId();
  const ayuda = useId();
  const [texto, setTexto] = useState('');
  const [aviso, setAviso] = useState('');

  function enviar(e: FormEvent) {
    e.preventDefault();
    const r = parsearTexto(texto);
    if (!r.ok) {
      setAviso(r.mensaje || 'No he entendido lo que pides. Prueba con una prenda o un color.');
      return;
    }
    setAviso('');
    onAplicar({ tipo: 'texto', texto: texto.trim(), constraints: r.constraints, entendido: r.entendido, mensaje: r.mensaje });
  }

  return (
    <Sheet open={open} onClose={onClose} title="Describe lo que quieres">
      <form className={styles.form} onSubmit={enviar}>
        <label htmlFor={campo} className={styles.etiqueta}>
          Cuéntame qué te apetece ponerte
        </label>
        <textarea
          id={campo}
          className={styles.campo}
          rows={3}
          maxLength={400}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          aria-describedby={ayuda}
          placeholder="Por ejemplo: falda roja para una cena"
        />
        <p id={ayuda} className={styles.ayuda}>
          Entiendo prendas, colores y ocasiones. También «nada de negro» o «algo de abrigo».
        </p>
        <p className={styles.aviso} role="status">
          {aviso}
        </p>
        <Button type="submit" variant="primary" size="lg" block icon={Search} disabled={texto.trim().length === 0}>
          Buscar outfits
        </Button>
      </form>
    </Sheet>
  );
}
