// Mensajes entre la hebra principal y el worker de «Qué me falta».
import type { Falta } from '../../engine/missing';
import type { EngineGarment } from '../../engine/types';

export type FaltaIn = { id: number; garments: EngineGarment[]; now: string };
export type FaltaOut = { id: number; ok: true; falta: Falta } | { id: number; ok: false; error: string };
