import { Injectable } from '@nestjs/common';
import { ConsultasAcademicasService } from '../consultas-academicas/consultas-academicas.service';
import { EstadoCalculo } from '../types/estado-calculo.types';
import { calcularCompletitudFicha } from '../../docentes/completitud-ficha';
import type { DocenteVigenteIP09 } from '../consultas-academicas/consultas-academicas.types';

// ── Evaluación de ítems C1, C2, C3 (FSD §6.1) ────────────────────────────────
// Usados por FilaDocenteListado.completitud (semáforo individual) en tablero-carrera.service.ts.
// No modificar sin revisar ese consumidor (DEUDA-MOD-AUT-COMPL-01).

/**
 * C1 — Datos personales (semáforo individual de docentes).
 *
 * Los campos NOT NULL del modelo (apellido, nombre, tipoDocumento, numeroDocumento)
 * siempre están presentes. Se evalúan los cuatro campos nullable con excepciones:
 *   sexo, fechaNacimiento → siempre requeridos.
 *   cuit                  → requerido, excepto si tipoDocumento = 'PASAPORTE'.
 *   pisoDepto             → Departamento/Partido; requerido, excepto si residencia ≠ Argentina.
 *
 * Nota: IP-09 utiliza calcularCompletitudFicha() como fuente de verdad.
 * Esta función se conserva para el semáforo individual de docentes en LD.
 */
export function evaluarC1(
  d: Pick<DocenteVigenteIP09, 'sexo' | 'fechaNacimiento' | 'cuit' | 'pisoDepto' | 'residencia' | 'tipoDocumento'>,
): boolean {
  if (!d.sexo?.trim()) return false;
  if (!d.fechaNacimiento) return false;
  const esPassport = d.tipoDocumento.toUpperCase() === 'PASAPORTE';
  if (!esPassport && !d.cuit?.trim()) return false;
  const esArgentina = !d.residencia || d.residencia.trim().toUpperCase() === 'ARGENTINA';
  if (esArgentina && !d.pisoDepto?.trim()) return false;
  return true;
}

/**
 * C2 — Título de grado (semáforo individual de docentes).
 *
 * tituloGrado almacena JSON [{denominacion, anio, pais, institucion}].
 * C2 = 1 cuando existe al menos un título con los cuatro campos informados.
 * Texto plano (legacy) o JSON inválido se clasifican como incompleto.
 */
export function evaluarC2(tituloGradoRaw: string | null): boolean {
  if (!tituloGradoRaw?.trim()) return false;
  let arr: unknown;
  try {
    arr = JSON.parse(tituloGradoRaw);
  } catch {
    return false;
  }
  if (!Array.isArray(arr) || arr.length === 0) return false;
  return (arr as unknown[]).some((t) => {
    if (typeof t !== 'object' || t === null) return false;
    const item = t as Record<string, unknown>;
    return (
      typeof item['denominacion'] === 'string' && item['denominacion'].trim() !== '' &&
      typeof item['anio'] === 'string' && item['anio'].trim() !== '' &&
      typeof item['pais'] === 'string' && item['pais'].trim() !== '' &&
      typeof item['institucion'] === 'string' && item['institucion'].trim() !== ''
    );
  });
}

/** C3 — Área de desempeño (semáforo individual de docentes). C3 = 1 cuando areaDisciplinarId está informado. */
export function evaluarC3(areaDisciplinarId: string | null): boolean {
  return areaDisciplinarId !== null;
}

// ── Tipos de resultado ────────────────────────────────────────────────────────

export interface ResultadoIP09 {
  totalDocentes: number;
  /** round(mean(completitud_i)), 0–100. null cuando estadoCalculo = NO_APLICA. */
  completitudPromedio: number | null;
  estadoCalculo: EstadoCalculo;
}

// ── Servicio ──────────────────────────────────────────────────────────────────

@Injectable()
export class IP09EvaluadorService {
  constructor(private readonly consultas: ConsultasAcademicasService) {}

  /**
   * Calcula IP-09 (Completitud promedio) para una carrera (FSD §6.3).
   * Universo: docentes activos con ≥1 VinculacionCatedra APROBADA en la carrera.
   * Fórmula: round(mean(calcularCompletitudFicha_i.porcentaje)).
   * Fuente de verdad: calcularCompletitudFicha() — misma función que la columna Ficha de LD.
   */
  async evaluarParaCarrera(carreraId: string): Promise<ResultadoIP09> {
    const { docentes } = await this.consultas.obtenerDocentesParaIP09(carreraId);

    if (docentes.length === 0) {
      return { totalDocentes: 0, completitudPromedio: null, estadoCalculo: EstadoCalculo.NO_APLICA };
    }

    // C4=1 por construcción del universo: todos los docentes tienen ≥1 VinculacionCatedra APROBADA.
    const vinculacionAprobada = [{ estado: 'APROBADA' }];
    const suma = docentes.reduce((acc, d) => {
      const { porcentaje } = calcularCompletitudFicha({
        sexo: d.sexo,
        fechaNacimiento: d.fechaNacimiento,
        cuit: d.cuit,
        tipoDocumento: d.tipoDocumento,
        tituloGrado: d.tituloGrado,
        areaDisciplinarId: d.areaDisciplinarId,
        subareaId: d.subareaId,
        vinculaciones: vinculacionAprobada,
      });
      return acc + porcentaje;
    }, 0);

    return {
      totalDocentes: docentes.length,
      completitudPromedio: Math.round(suma / docentes.length),
      estadoCalculo: EstadoCalculo.CALCULADO,
    };
  }
}
