import { Screen } from '../../app/Screen';
import { Card } from '../../ui/Card';
import { BackupSection } from './BackupSection';
import { LocationCard } from './LocationCard';
import styles from './SettingsScreen.module.css';

export function SettingsScreen() {
  return (
    <Screen title="Ajustes" back>
      <Card as="section" aria-labelledby="ajustes-datos">
        <h2 id="ajustes-datos">Tus datos</h2>
        <p className={styles.text}>Tus datos viven solo en este móvil. Nada se sube a internet.</p>
      </Card>
      <LocationCard />
      <BackupSection />
      <Card as="section" aria-labelledby="ajustes-creditos">
        <h2 id="ajustes-creditos">Créditos y licencias</h2>
        <ul className={styles.list}>
          <li>
            Previsión del tiempo y búsqueda de ciudades:{' '}
            <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">
              Open-Meteo.com
              <span className="visually-hidden"> (se abre en otra pestaña)</span>
            </a>
            , licencia CC BY 4.0.
          </li>
          <li>Tipografías Fraunces y Figtree, licencia SIL OFL 1.1.</li>
          <li>Iconos Lucide, licencia ISC.</li>
          <li>React, licencia MIT.</li>
          <li>Esta app, licencia AGPL-3.0-or-later.</li>
        </ul>
      </Card>
      <p className={styles.version}>Versión {__APP_VERSION__}</p>
    </Screen>
  );
}
