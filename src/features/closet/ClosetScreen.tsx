import { useState } from 'react';
import { Plus, Shirt } from 'lucide-react';
import { Screen } from '../../app/Screen';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import { Sheet } from '../../ui/Sheet';
import styles from './ClosetScreen.module.css';

export function ClosetScreen() {
  const [adding, setAdding] = useState(false);

  return (
    <Screen title="Armario">
      <EmptyState
        icon={Shirt}
        tone="mint"
        title="Tu armario está vacío"
        text="Empieza por lo que más te pones. Con 5 prendas ya te propongo outfits."
      />
      <div className={styles.dock}>
        <Button variant="primary" size="lg" block icon={Plus} onClick={() => setAdding(true)}>
          Añadir prenda
        </Button>
      </div>
      <Sheet open={adding} onClose={() => setAdding(false)} title="Añadir prenda">
        <p>Todavía no puedes guardar prendas: la cámara llega en la próxima versión.</p>
        <Button block onClick={() => setAdding(false)}>
          Entendido
        </Button>
      </Sheet>
    </Screen>
  );
}
