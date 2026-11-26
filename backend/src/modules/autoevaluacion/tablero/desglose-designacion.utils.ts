export interface DocenteConDesignacion {
  /**
   * VinculacionCatedra.id — identificador único de la vinculación para deduplicación técnica.
   * Opcional para compatibilidad con mocks de tests; en producción siempre presente.
   * Cuando ausente, el llamador garantiza que no hay duplicados técnicos.
   */
  id?: string;
  designacion: { nombre: string };
}

export interface DesgloseDesignacionResult {
  regular:   { cantidad: number; porcentaje: number; rentado: number; adHonorem: number };
  interina:  { cantidad: number; porcentaje: number; rentado: number; adHonorem: number };
  contratado: { cantidad: number; porcentaje: number };
  /** RR + RAH + IR + IAH + C. Denominador de los porcentajes. */
  totalDesignaciones: number;
}

/**
 * Clasifica designaciones académicas elegibles por tipo CONEAU.
 *
 * Unidad de conteo (MOD-AUT-CP-DES-02): cada vinculación académica distinta,
 * independientemente del docente. Un docente con dos vinculaciones REGULAR AD HONOREM
 * aporta dos unidades a adHonorem, no una.
 *
 * regular.cantidad   = rentado + adHonorem  (suma, no unión de docentes).
 * interina.cantidad  = rentado + adHonorem  (suma, no unión de docentes).
 * totalDesignaciones = regular + interina + contratado.
 * Porcentajes: n / totalDesignaciones × 100, redondeado.
 *
 * Deduplicación técnica: por v.id (VinculacionCatedra.id). Una misma vinculación
 * recuperada múltiples veces por el llamador se contabiliza una sola vez.
 */
export function calcularDesgloseDesignacion(
  vincs: DocenteConDesignacion[],
): DesgloseDesignacionResult {
  const seen = new Set<string>();
  let _autoId = 0;
  let rr = 0, rah = 0, ir = 0, iah = 0, c = 0;

  for (const v of vincs) {
    const key = v.id ?? `__auto_${++_autoId}`;
    if (seen.has(key)) continue;
    seen.add(key);

    switch (v.designacion.nombre.toUpperCase().trim()) {
      case 'REGULAR RENTADO':     rr++;  break;
      case 'REGULAR AD HONOREM':  rah++; break;
      case 'INTERINO RENTADO':    ir++;  break;
      case 'INTERINO AD HONOREM': iah++; break;
      case 'CONTRATADO':          c++;   break;
    }
  }

  const regular  = rr + rah;
  const interina = ir + iah;
  const totalDesignaciones = regular + interina + c;

  const pct = (n: number): number =>
    totalDesignaciones > 0 ? Math.round((n / totalDesignaciones) * 100) : 0;

  return {
    regular:    { cantidad: regular,  porcentaje: pct(regular),  rentado: rr,  adHonorem: rah },
    interina:   { cantidad: interina, porcentaje: pct(interina), rentado: ir,  adHonorem: iah },
    contratado: { cantidad: c,        porcentaje: pct(c) },
    totalDesignaciones,
  };
}
