export type SlotId = 'arriba' | 'abajo' | 'abrigo' | 'calzado' | 'bolso' | 'accesorio';

const PATHS: Record<SlotId, string[]> = {
  arriba: [
    'M17 6 L6 12 L10 20 L14 18 V42 H34 V18 L38 20 L42 12 L31 6 C30 9 27 11 24 11 C21 11 18 9 17 6 Z',
  ],
  abajo: ['M14 5 H34 L36 43 H26 L24 18 L22 43 H12 Z'],
  abrigo: ['M17 5 L24 13 L31 5 L42 12 L40 43 H28 V20 H20 V43 H8 L6 12 Z'],
  calzado: ['M5 30 V22 C5 22 12 24 16 18 L22 22 C26 24 32 24 37 28 C41 30 43 33 43 36 V38 H5 Z'],
  bolso: ['M10 18 H38 L41 42 H7 Z', 'M17 18 V14 C17 9 31 9 31 14 V18'],
  accesorio: [
    'M5 20 H21 V30 C21 34 18 36 14 36 H12 C8 36 5 33 5 29 Z',
    'M27 20 H43 V29 C43 33 40 36 36 36 H34 C30 36 27 34 27 30 Z',
    'M21 22 C23 20 25 20 27 22',
  ],
};

/** Silueta punteada de cada hueco. Decorativa: el nombre va siempre en texto junto a ella. */
export function Silhouette({ slot }: { slot: SlotId }) {
  return (
    <svg
      viewBox="0 0 48 48"
      width="64"
      height="64"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeDasharray="3 4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[slot].map((d) => (
        <path key={d} d={d} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}
