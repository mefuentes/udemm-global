export interface DocenteConDesignacion {
  /**
   * VinculacionCatedra.id — identificador único de la vinculación para deduplicación técnica.
   * Opcional para compatibilidad con mocks de tests; en producción siempre presente.
   * Cuando ausente, el llamador garantiza que no hay duplicados técnicos.
   */
  id?: string;
  /** Identificador del docente. Requerido para la deduplicación por docente único (DES-04). */
  docenteId: string;
  designacion: { nombre: string };
}

export interface DesgloseDesignacionResult {
  regular:   { cantidad: number; porcentaje: number; rentado: number; adHonorem: number };
  interina:  { cantidad: number; porcentaje: number; rentado: number; adHonorem: number };
  contratado: { cantidad: number; porcentaje: number };
  /**
   * Total de docentes elegibles CP. Denominador de los porcentajes.
   * Incluye docentes sin designación reconocida.
   */
  totalDocentes: number;
}

/**
 * Clasifica designaciones académicas elegibles por docente único y tipo CONEAU.
 *
 * Unidad de conteo (MOD-AUT-CP-DES-04): docentes únicos por tipo de designación.
 * Un docente con múltiples vinculaciones del mismo tipo se contabiliza una sola vez.
 *
 * regular.cantidad   = cardinalidad de la unión (RR ∪ RAH), no la suma.
 * interina.cantidad  = cardinalidad de la unión (IR ∪ IAH), no la suma.
 * Las categorías principales no son excluyentes; su suma puede superar totalDocentes.
 *
 * Denominador: totalDocentes (pasado por el llamador; incluye docentes sin designación reconocida).
 * Porcentajes: n / totalDocentes × 100, redondeado. 0 cuando totalDocentes = 0.
 *
 * Deduplicación técnica: por v.id (VinculacionCatedra.id). Una misma vinculación
 * recuperada múltiples veces por el llamador se contabiliza una sola vez.
 */
export function calcularDesgloseDesignacion(
  vincs: DocenteConDesignacion[],
  totalDocentes: number,
): DesgloseDesignacionResult {
  const seen = new Set<string>();
  let _autoId = 0;

  const rrDocentes  = new Set<string>();
  const rahDocentes = new Set<string>();
  const irDocentes  = new Set<string>();
  const iahDocentes = new Set<string>();
  const cDocentes   = new Set<string>();

  for (const v of vincs) {
    const key = v.id ?? `__auto_${++_autoId}`;
    if (seen.has(key)) continue;
    seen.add(key);

    switch (v.designacion.nombre.toUpperCase().trim()) {
      case 'REGULAR RENTADO':     rrDocentes.add(v.docenteId);  break;
      case 'REGULAR AD HONOREM':  rahDocentes.add(v.docenteId); break;
      case 'INTERINO RENTADO':    irDocentes.add(v.docenteId);  break;
      case 'INTERINO AD HONOREM': iahDocentes.add(v.docenteId); break;
      case 'CONTRATADO':          cDocentes.add(v.docenteId);   break;
    }
  }

  const regularDocentes  = new Set([...rrDocentes,  ...rahDocentes]);
  const interinoDocentes = new Set([...irDocentes,  ...iahDocentes]);

  const rr  = rrDocentes.size;
  const rah = rahDocentes.size;
  const ir  = irDocentes.size;
  const iah = iahDocentes.size;
  const c   = cDocentes.size;
  const regular  = regularDocentes.size;
  const interina = interinoDocentes.size;

  const pct = (n: number): number =>
    totalDocentes > 0 ? Math.round((n / totalDocentes) * 100) : 0;

  return {
    regular:    { cantidad: regular,  porcentaje: pct(regular),  rentado: rr,  adHonorem: rah },
    interina:   { cantidad: interina, porcentaje: pct(interina), rentado: ir,  adHonorem: iah },
    contratado: { cantidad: c,        porcentaje: pct(c) },
    totalDocentes,
  };
}
