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
 * Determina el máximo nivel de posgrado CONEAU de un docente.
 *
 * Parsea el JSON de Docente.tituloPosgrado (array de registros con campo `tipo`).
 * El campo `tipo` coincide con los nombres del catálogo TipoPosgrado.
 * Se aplica la jerarquía DOCTORADO > MAESTRIA > ESPECIALIZACION.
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
          typeof (item as Record<string, unknown>).tipo === 'string' &&
          ((item as Record<string, unknown>).tipo as string).toUpperCase() === nivel,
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
