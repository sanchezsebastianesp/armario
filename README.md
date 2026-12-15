# Armario

App web instalable (PWA) para organizar tu ropa y combinar outfits. Subes fotos de tus prendas, creas outfits a mano y la app te propone combinaciones que casan bien, con un motor de reglas de estilismo que aprende de lo que te gusta.

- **Local primero.** Las fotos y los datos se guardan solo en el dispositivo (IndexedDB). No hay cuentas ni servidor.
- **Accesible.** No transmite significado solo con color: pensada para personas con daltonismo.
- **Sin coste y sin IA.** Todo corre en el navegador: el color lo calcula la propia app, las prendas se etiquetan a mano y los motivos son plantillas. Solo se consulta Open-Meteo para el tiempo.

Estado: versión 1. El nombre es provisional.

## Desarrollo

Requiere Node 20.19 o superior.

```sh
npm install
npm run dev        # servidor de desarrollo
npm run test       # tests unitarios (vitest)
npm run build      # comprueba tipos y genera dist/
npm run e2e        # Playwright con el Edge del sistema (Pixel 7 emulado, axe, daltonismo)
npm run lighthouse # Lighthouse móvil y escritorio sobre el build
```

La galería de componentes está en `#/componentes` solo en desarrollo.

## Licencia

AGPL-3.0-or-later. Consulta `LICENSE`.

## Créditos

- Previsión del tiempo: [Open-Meteo.com](https://open-meteo.com/), licencia CC BY 4.0.
- Tipografías Fraunces y Figtree, licencia SIL OFL 1.1.
- Iconos [Lucide](https://lucide.dev/), licencia ISC.
