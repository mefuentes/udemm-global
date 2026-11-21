export type EstadoSemaforo =
  | 'EN_ORDEN'
  | 'A_REVISAR'
  | 'REQUIERE_ACCION'
  | 'NO_DETERMINABLE';

export interface ResultadoSemaforo {
  estado: EstadoSemaforo;
  /** min(completitud, consistencia). null cuando no es determinable. */
  valorMinimo: number | null;
}

const ESTADOS_INVALIDOS = new Set(['NO_APLICA', 'NO_DETERMINABLE', 'NO_IMPLEMENTADO']);

/**
 * Calcula el semáforo del plan como min(completitud, consistencia).
 * Devuelve NO_DETERMINABLE si alguno de los indicadores no tiene valor válido.
 */
export function calcularSemaforo(
  completitudValor:  number | null,
  completitudEstado: string,
  consistenciaValor:  number | null,
  consistenciaEstado: string,
): ResultadoSemaforo {
  if (
    ESTADOS_INVALIDOS.has(completitudEstado)  ||
    ESTADOS_INVALIDOS.has(consistenciaEstado) ||
    completitudValor  === null ||
    consistenciaValor === null ||
    !isFinite(completitudValor)  ||
    !isFinite(consistenciaValor)
  ) {
    return { estado: 'NO_DETERMINABLE', valorMinimo: null };
  }

  const valorMinimo = Math.min(completitudValor, consistenciaValor);

  if (valorMinimo >= 90) return { estado: 'EN_ORDEN',        valorMinimo };
  if (valorMinimo >= 60) return { estado: 'A_REVISAR',       valorMinimo };
  return                        { estado: 'REQUIERE_ACCION', valorMinimo };
}
