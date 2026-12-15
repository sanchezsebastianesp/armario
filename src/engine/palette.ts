// Paleta curada (PLAN §6.2). Fuente única de nombres de color de la app.
// Los nombres se muestran siempre como texto: nunca se distingue una prenda solo por su color.

export type Family = 'neutro' | 'cromático';
export type Temperature = 'cálido' | 'frío' | '—';

export type PaletteEntry = {
  name: string;
  hex: string;
  family: Family;
  temperature: Temperature;
};

export const PALETTE: readonly PaletteEntry[] = [
  { name: 'blanco', hex: '#F5F5F2', family: 'neutro', temperature: '—' },
  { name: 'crudo', hex: '#EDE6D6', family: 'neutro', temperature: 'cálido' },
  { name: 'beige', hex: '#D8C3A5', family: 'neutro', temperature: 'cálido' },
  { name: 'arena', hex: '#C9B28F', family: 'neutro', temperature: 'cálido' },
  { name: 'camel', hex: '#B58450', family: 'neutro', temperature: 'cálido' },
  { name: 'marrón', hex: '#6B4A2F', family: 'neutro', temperature: 'cálido' },
  { name: 'gris claro', hex: '#C8C8C8', family: 'neutro', temperature: '—' },
  { name: 'gris', hex: '#8C8C8C', family: 'neutro', temperature: '—' },
  { name: 'gris marengo', hex: '#4A4A4F', family: 'neutro', temperature: '—' },
  { name: 'negro', hex: '#1E1E1E', family: 'neutro', temperature: '—' },
  { name: 'azul marino', hex: '#1F2A44', family: 'neutro', temperature: 'frío' },
  { name: 'denim claro', hex: '#8FA9C8', family: 'neutro', temperature: 'frío' },
  { name: 'denim', hex: '#4A6A8F', family: 'neutro', temperature: 'frío' },
  { name: 'azul', hex: '#3A6FB0', family: 'cromático', temperature: 'frío' },
  { name: 'celeste', hex: '#A9CBE8', family: 'cromático', temperature: 'frío' },
  { name: 'verde salvia', hex: '#9CAF88', family: 'cromático', temperature: 'frío' },
  { name: 'verde oliva', hex: '#6B6B3A', family: 'cromático', temperature: 'cálido' },
  { name: 'verde botella', hex: '#2E4B3A', family: 'cromático', temperature: 'frío' },
  { name: 'rojo', hex: '#B3262E', family: 'cromático', temperature: 'cálido' },
  { name: 'burdeos', hex: '#6E1F2B', family: 'cromático', temperature: 'cálido' },
  { name: 'rosa palo', hex: '#E8C4C4', family: 'cromático', temperature: 'cálido' },
  { name: 'rosa', hex: '#D97A97', family: 'cromático', temperature: 'cálido' },
  { name: 'mostaza', hex: '#C9A227', family: 'cromático', temperature: 'cálido' },
  { name: 'naranja', hex: '#D9782D', family: 'cromático', temperature: 'cálido' },
  { name: 'lila', hex: '#B9A3C9', family: 'cromático', temperature: 'frío' },
  { name: 'morado', hex: '#5E3A6E', family: 'cromático', temperature: 'frío' },
];
