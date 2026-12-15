import { useState } from 'react';
import { navigate } from '../../app/router';
import { Screen } from '../../app/Screen';
import { Button } from '../../ui/Button';
import { Sheet } from '../../ui/Sheet';
import { Silhouette, type SlotId } from './silhouettes';
import styles from './BuilderScreen.module.css';

const SLOTS: ReadonlyArray<{ id: SlotId; label: string }> = [
  { id: 'arriba', label: 'Arriba' },
  { id: 'abajo', label: 'Abajo o vestido' },
  { id: 'abrigo', label: 'Abrigo' },
  { id: 'calzado', label: 'Calzado' },
  { id: 'bolso', label: 'Bolso' },
  { id: 'accesorio', label: 'Accesorio' },
];

export function BuilderScreen() {
  const [slot, setSlot] = useState<SlotId | null>(null);
  const current = SLOTS.find((s) => s.id === slot);

  return (
    <Screen title="Crear">
      <ul className={styles.grid}>
        {SLOTS.map(({ id, label }) => (
          <li key={id}>
            <button type="button" className={styles.slot} onClick={() => setSlot(id)}>
              <Silhouette slot={id} />
              <span className={styles.label}>{label}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className={styles.note}>Necesitas al menos 5 prendas para que te proponga combinaciones.</p>
      <Button variant="primary" size="lg" block onClick={() => navigate('armario')}>
        Ir al armario
      </Button>
      <Sheet open={slot !== null} onClose={() => setSlot(null)} title={current?.label ?? ''}>
        <p>Aún no tienes prendas de esta categoría.</p>
        <Button
          variant="primary"
          size="lg"
          block
          onClick={() => {
            setSlot(null);
            navigate('armario');
          }}
        >
          Ir al armario
        </Button>
      </Sheet>
    </Screen>
  );
}
