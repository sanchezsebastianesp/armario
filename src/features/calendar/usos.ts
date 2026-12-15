// Las cuentas de uso viven en `src/db/usos.ts` para que Hoy («Me lo pongo hoy») y el Diario compartan
// una sola vía de sumar usos y no cuenten dos veces. Se reexportan aquí para el resto del Diario.
export * from '../../db/usos';
