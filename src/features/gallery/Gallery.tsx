import { useState } from 'react';
import { Heart, Plus, Shirt } from 'lucide-react';
import { Screen } from '../../app/Screen';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Chip } from '../../ui/Chip';
import { EmptyState } from '../../ui/EmptyState';
import { Sheet } from '../../ui/Sheet';
import { useToast } from '../../ui/Toast';
import styles from './Gallery.module.css';

const FILTERS = ['Camisetas', 'Pantalones', 'Vestidos', 'Abrigos'];

// Fondos oscuros llevan texto --on-primary; el resto, texto --text.
const SWATCHES: ReadonlyArray<{ token: string; dark: boolean }> = [
  { token: '--primary', dark: true },
  { token: '--accent-ink', dark: true },
  { token: '--warn', dark: true },
  { token: '--ok', dark: true },
  { token: '--error', dark: true },
  { token: '--mint', dark: false },
  { token: '--lilac', dark: false },
  { token: '--peach', dark: false },
  { token: '--blush', dark: false },
  { token: '--surface', dark: false },
  { token: '--surface-2', dark: false },
  { token: '--border', dark: false },
];

/** Solo desarrollo: #/componentes. No entra en el build de producción. */
export default function Gallery() {
  const toast = useToast();
  const [sheet, setSheet] = useState(false);
  const [selected, setSelected] = useState<string[]>(['Camisetas']);

  const toggle = (name: string) =>
    setSelected((prev) => (prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]));

  return (
    <Screen title="Componentes" back>
      <section className={styles.group} aria-labelledby="g-botones">
        <h2 id="g-botones">Botones</h2>
        <Button variant="primary" size="lg" block icon={Plus}>
          Principal
        </Button>
        <Button block icon={Heart}>
          Secundario
        </Button>
        <Button variant="ghost" block>
          Discreto
        </Button>
        <Button block disabled>
          Desactivado
        </Button>
      </section>

      <section className={styles.group} aria-labelledby="g-chips">
        <h2 id="g-chips">Chips</h2>
        <div className={styles.chips}>
          {FILTERS.map((name) => (
            <Chip key={name} selected={selected.includes(name)} onClick={() => toggle(name)}>
              {name}
            </Chip>
          ))}
        </div>
      </section>

      <section className={styles.group} aria-labelledby="g-cards">
        <h2 id="g-cards">Tarjetas</h2>
        <Card variant="flat">Con borde, sin sombra.</Card>
        <Card variant="raised">Con sombra, sin borde.</Card>
        <Card variant="pastel" tone="mint">
          Menta
        </Card>
        <Card variant="pastel" tone="lilac">
          Lila
        </Card>
        <Card variant="pastel" tone="peach">
          Melocotón
        </Card>
        <Card variant="pastel" tone="blush">
          Rosa
        </Card>
      </section>

      <section className={styles.group} aria-labelledby="g-hoja">
        <h2 id="g-hoja">Hoja y avisos</h2>
        <Button block onClick={() => setSheet(true)}>
          Abrir hoja
        </Button>
        <Button block onClick={() => toast.ok('Prenda guardada.')}>
          Aviso correcto
        </Button>
        <Button block onClick={() => toast.error('No se pudo guardar. Inténtalo de nuevo.')}>
          Aviso de error
        </Button>
        <Button block onClick={() => toast.info('Sin conexión: usando el último tiempo guardado.')}>
          Aviso informativo
        </Button>
        <Sheet open={sheet} onClose={() => setSheet(false)} title="Hoja de ejemplo">
          <p>Se cierra con el botón, con Esc o tocando fuera.</p>
          <Button block onClick={() => setSheet(false)}>
            Entendido
          </Button>
        </Sheet>
      </section>

      <section className={styles.group} aria-labelledby="g-vacio">
        <h2 id="g-vacio">Estado vacío</h2>
        <Card variant="flat">
          <EmptyState icon={Shirt} tone="mint" title="Tu armario está vacío" text="Empieza por lo que más te pones." />
        </Card>
      </section>

      <section className={styles.group} aria-labelledby="g-paleta">
        <h2 id="g-paleta">Paleta</h2>
        <ul className={styles.swatches}>
          {SWATCHES.map(({ token, dark }) => (
            <li
              key={token}
              className={dark ? styles.swatchDark : styles.swatchLight}
              style={{ background: `var(${token})` }}
            >
              {token}
            </li>
          ))}
        </ul>
      </section>
    </Screen>
  );
}
