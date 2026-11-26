import type { EstadoSemaforoPlantel, FilaDocenteMateria, SemaforoPlantelDto } from './tablero-carrera.dto';

/**
 * Calcula el Semáforo del Plantel Docente (MOD-AUT-SEMCARR-01).
 *
 * S_plantel = min(ip10Puntaje, porcentajeFichasEnOrden).
 * "En Orden": completitudFichaDocente === 100 AND !alertas.fichaIncompleta.
 * Bandas: ≥90 → EN_ORDEN; ≥60 → A_REVISAR; <60 → REQUIERE_ACCION.
 * NO_DETERMINABLE cuando filas está vacío o no disponible.
 *
 * Nota: completitudFichaDocente usa calcularCompletitudFicha() (completitud-ficha.ts),
 * cuya fórmula C1/C3 difiere de IP-09.evaluador (ver DT-MOD-AUT-001).
 */
export function calcularSemaforoPlantel(
  filas: FilaDocenteMateria[] | undefined,
  ip10Puntaje: number,
): SemaforoPlantelDto {
  if (!filas || filas.length === 0) {
    return { estado: 'NO_DETERMINABLE', valorMinimo: null, porcentajeFichasEnOrden: null };
  }

  const total = filas.length;
  const enOrden = filas.filter(
    f => f.completitudFichaDocente === 100 && !f.alertas.fichaIncompleta,
  ).length;
  const porcentajeFichasEnOrden = Math.round((enOrden / total) * 100);
  const valorMinimo = Math.min(ip10Puntaje, porcentajeFichasEnOrden);

  const estado: EstadoSemaforoPlantel =
    valorMinimo >= 90 ? 'EN_ORDEN' :
    valorMinimo >= 60 ? 'A_REVISAR' :
    'REQUIERE_ACCION';

  return { estado, valorMinimo, porcentajeFichasEnOrden };
}
