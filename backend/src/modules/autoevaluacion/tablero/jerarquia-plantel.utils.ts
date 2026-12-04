export interface CargoParaJerarquia {
  docenteId: string;
  cargoId: string;
  cargo: { nombre: string };
  designacion: { nombre: string };
}

export interface JerarquiaPlantelResult {
  profesores: { cargo: string; cargos: number }[];
  totalProfesores: number;
  auxiliares: { cargo: string; cargos: number }[];
  totalAuxiliares: number;
  otros: number;
}

const CARGOS_PROFESOR = new Set([
  'TITULAR',
  'PROFESOR TITULAR',
  'ASOCIADO',
  'PROFESOR ASOCIADO',
  'ADJUNTO',
  'PROFESOR ADJUNTO',
]);

const CARGOS_AUXILIAR = new Set([
  'JTP',
  'JEFE DE TRABAJOS PRÁCTICOS',
  'JEFE DE TRABAJOS PRACTICOS',
  'AYUDANTE GRADUADO',
  'AYUDANTE NO GRADUADO',
]);

function categorizarCargo(nombre: string): 'P' | 'A' | null {
  const n = nombre.trim().toUpperCase();
  if (CARGOS_PROFESOR.has(n)) return 'P';
  if (CARGOS_AUXILIAR.has(n)) return 'A';
  return null;
}

/**
 * MOD-AUT-CP-JER-04: deduplica por (docenteId, cargoId, tipoDesignacion).
 * Un docente con el mismo cargo y distinto tipo de designación cuenta como cargos separados.
 */
export function calcularJerarquiaPlantel(cargos: CargoParaJerarquia[]): JerarquiaPlantelResult {
  const seen = new Set<string>();
  const cargoNombreConteo = new Map<string, number>();
  let totalProfesores = 0;
  let totalAuxiliares = 0;
  let otros = 0;

  for (const c of cargos) {
    const key = `${c.docenteId}:${c.cargoId}:${c.designacion.nombre.toUpperCase().trim()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const nombre = c.cargo.nombre;
    const cat = categorizarCargo(nombre);
    cargoNombreConteo.set(nombre, (cargoNombreConteo.get(nombre) ?? 0) + 1);
    if (cat === 'P') totalProfesores++;
    else if (cat === 'A') totalAuxiliares++;
    else otros++;
  }

  const profesores: { cargo: string; cargos: number }[] = [];
  const auxiliares: { cargo: string; cargos: number }[] = [];
  for (const [cargo, count] of cargoNombreConteo.entries()) {
    const cat = categorizarCargo(cargo);
    if (cat === 'P') profesores.push({ cargo, cargos: count });
    else if (cat === 'A') auxiliares.push({ cargo, cargos: count });
  }

  return {
    profesores: profesores.sort((a, b) => b.cargos - a.cargos),
    totalProfesores,
    auxiliares: auxiliares.sort((a, b) => b.cargos - a.cargos),
    totalAuxiliares,
    otros,
  };
}
