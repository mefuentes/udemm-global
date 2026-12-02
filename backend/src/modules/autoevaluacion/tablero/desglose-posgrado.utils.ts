import { JERARQUIA_POSGRADO, NOMBRE_POSGRADO } from '../catalogo/tipo-posgrado.service';

/** Docente con sus registros de posgrado como JSON (campo Docente.tituloPosgrado). */
export interface DocenteConMaxPosgrado {
  tituloPosgrado: string | null;
}

/** Conteos de docentes por máximo nivel de posgrado CONEAU. */
export interface DesglosePosgradoResult {
  doctorado: number;
  maestria: number;
  especializacion: number;
}

/**
 * Normaliza un valor de tipo de posgrado para compararlo con los niveles canónicos.
 *
 * Elimina espacios extremos, descompone tildes vía NFD, elimina marcas diacríticas
 * y convierte a mayúsculas. Tolerancia necesaria para datos históricos ingresados
 * antes de que el catálogo TipoPosgrado fuera obligatorio (ej: "Maestría", "maestría").
 *
 * @internal
 */
export function normalizarTipoPosgrado(tipo: unknown): string {
  if (typeof tipo !== 'string') return '';
  return tipo
    .trim()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase();
}

/**
 * Determina el máximo nivel de posgrado CONEAU de un docente.
 *
 * Parsea el JSON de Docente.tituloPosgrado (array de registros con campo `tipo`).
 * Se aplica la jerarquía DOCTORADO > MAESTRIA > ESPECIALIZACION.
 * El campo `tipo` se normaliza antes de comparar (tildes, espacios, case).
 */
function getMaxNivelPosgrado(tituloPosgrado: string | null): string | null {
  if (!tituloPosgrado) return null;
  try {
    const items: unknown = JSON.parse(tituloPosgrado);
    if (!Array.isArray(items)) return null;
    for (const nivel of JERARQUIA_POSGRADO) {
      if (items.some(
        (item): boolean =>
          typeof item === 'object' &&
          item !== null &&
          normalizarTipoPosgrado((item as Record<string, unknown>).tipo) === nivel,
      )) {
        return nivel;
      }
    }
  } catch {
    // JSON malformado: no contabilizar
  }
  return null;
}

/**
 * Clasifica cada docente en su máximo nivel de posgrado CONEAU.
 *
 * Fuente: Docente.tituloPosgrado (JSON con array de registros {tipo, denominacion, ...}).
 * Tipos desconocidos o JSON malformado no se contabilizan.
 *
 * Invariante: doctorado + maestria + especializacion = docentes con posgrado válido.
 */
export function calcularDesglosePosgrado(docentes: DocenteConMaxPosgrado[]): DesglosePosgradoResult {
  let doctorado = 0;
  let maestria = 0;
  let especializacion = 0;

  for (const d of docentes) {
    const max = getMaxNivelPosgrado(d.tituloPosgrado);
    if (max === NOMBRE_POSGRADO.DOCTORADO)             doctorado++;
    else if (max === NOMBRE_POSGRADO.MAESTRIA)          maestria++;
    else if (max === NOMBRE_POSGRADO.ESPECIALIZACION)   especializacion++;
    // null, JSON vacío o tipo desconocido: no se contabiliza
  }

  return { doctorado, maestria, especializacion };
}
