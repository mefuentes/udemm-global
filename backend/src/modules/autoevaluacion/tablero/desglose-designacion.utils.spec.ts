import { calcularDesgloseDesignacion, type DocenteConDesignacion } from './desglose-designacion.utils';

// ── Helpers ───────────────────────────────────────────────────────────────────

let _idSeq = 0;
function resetIds() { _idSeq = 0; }

/** Vinculación con id único autogenerado. */
function vinc(nombre: string): DocenteConDesignacion {
  return { id: `vc-${++_idSeq}`, designacion: { nombre } };
}

/** Vinculación con id explícito (para tests de dedup técnica). */
function vincId(id: string, nombre: string): DocenteConDesignacion {
  return { id, designacion: { nombre } };
}

beforeEach(() => resetIds());

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('calcularDesgloseDesignacion (MOD-AUT-CP-DES-02)', () => {

  // ── T01-T05: una designación, una vinculación ─────────────────────────────

  it('T01: una designación REGULAR RENTADO → Regular=1, Rentado=1, AdHonorem=0', () => {
    const r = calcularDesgloseDesignacion([vinc('REGULAR RENTADO')]);
    expect(r.regular.cantidad).toBe(1);
    expect(r.regular.rentado).toBe(1);
    expect(r.regular.adHonorem).toBe(0);
    expect(r.interina.cantidad).toBe(0);
    expect(r.contratado.cantidad).toBe(0);
    expect(r.totalDesignaciones).toBe(1);
  });

  it('T02: una designación REGULAR AD HONOREM → Regular=1, Rentado=0, AdHonorem=1', () => {
    const r = calcularDesgloseDesignacion([vinc('REGULAR AD HONOREM')]);
    expect(r.regular.cantidad).toBe(1);
    expect(r.regular.rentado).toBe(0);
    expect(r.regular.adHonorem).toBe(1);
    expect(r.interina.cantidad).toBe(0);
    expect(r.contratado.cantidad).toBe(0);
    expect(r.totalDesignaciones).toBe(1);
  });

  it('T03: una designación INTERINO RENTADO → Interino=1, Rentado=1, AdHonorem=0', () => {
    const r = calcularDesgloseDesignacion([vinc('INTERINO RENTADO')]);
    expect(r.interina.cantidad).toBe(1);
    expect(r.interina.rentado).toBe(1);
    expect(r.interina.adHonorem).toBe(0);
    expect(r.regular.cantidad).toBe(0);
    expect(r.contratado.cantidad).toBe(0);
    expect(r.totalDesignaciones).toBe(1);
  });

  it('T04: una designación INTERINO AD HONOREM → Interino=1, Rentado=0, AdHonorem=1', () => {
    const r = calcularDesgloseDesignacion([vinc('INTERINO AD HONOREM')]);
    expect(r.interina.cantidad).toBe(1);
    expect(r.interina.rentado).toBe(0);
    expect(r.interina.adHonorem).toBe(1);
    expect(r.regular.cantidad).toBe(0);
    expect(r.contratado.cantidad).toBe(0);
    expect(r.totalDesignaciones).toBe(1);
  });

  it('T05: una designación CONTRATADO → Contratado=1', () => {
    const r = calcularDesgloseDesignacion([vinc('CONTRATADO')]);
    expect(r.contratado.cantidad).toBe(1);
    expect(r.regular.cantidad).toBe(0);
    expect(r.interina.cantidad).toBe(0);
    expect(r.totalDesignaciones).toBe(1);
  });

  // ── T06-T07: múltiples vinculaciones del mismo tipo ───────────────────────

  it('T06: un docente con dos vinculaciones REGULAR AD HONOREM distintas → Regular=2, AdHonorem=2', () => {
    const r = calcularDesgloseDesignacion([
      vinc('REGULAR AD HONOREM'),  // materia A
      vinc('REGULAR AD HONOREM'),  // materia B
    ]);
    expect(r.regular.cantidad).toBe(2);
    expect(r.regular.adHonorem).toBe(2);
    expect(r.regular.rentado).toBe(0);
    expect(r.totalDesignaciones).toBe(2);
  });

  it('T07: un docente con tres vinculaciones REGULAR RENTADO distintas → Regular=3, Rentado=3', () => {
    const r = calcularDesgloseDesignacion([
      vinc('REGULAR RENTADO'),
      vinc('REGULAR RENTADO'),
      vinc('REGULAR RENTADO'),
    ]);
    expect(r.regular.cantidad).toBe(3);
    expect(r.regular.rentado).toBe(3);
    expect(r.regular.adHonorem).toBe(0);
    expect(r.totalDesignaciones).toBe(3);
  });

  // ── T08-T10: combinaciones dentro y entre categorías ─────────────────────

  it('T08: un docente con Regular Rentado y Regular Ad Honorem → Regular=2 (suma, no unión)', () => {
    const r = calcularDesgloseDesignacion([
      vinc('REGULAR RENTADO'),
      vinc('REGULAR AD HONOREM'),
    ]);
    expect(r.regular.cantidad).toBe(2);
    expect(r.regular.rentado).toBe(1);
    expect(r.regular.adHonorem).toBe(1);
    expect(r.totalDesignaciones).toBe(2);
  });

  it('T09: un docente con Interino Rentado e Interino Ad Honorem → Interino=2 (suma, no unión)', () => {
    const r = calcularDesgloseDesignacion([
      vinc('INTERINO RENTADO'),
      vinc('INTERINO AD HONOREM'),
    ]);
    expect(r.interina.cantidad).toBe(2);
    expect(r.interina.rentado).toBe(1);
    expect(r.interina.adHonorem).toBe(1);
    expect(r.totalDesignaciones).toBe(2);
  });

  it('T10: un docente con dos vinculaciones CONTRATADO distintas → Contratado=2', () => {
    const r = calcularDesgloseDesignacion([
      vinc('CONTRATADO'),
      vinc('CONTRATADO'),
    ]);
    expect(r.contratado.cantidad).toBe(2);
    expect(r.regular.cantidad).toBe(0);
    expect(r.interina.cantidad).toBe(0);
    expect(r.totalDesignaciones).toBe(2);
  });

  // ── T11: deduplicación técnica por id ────────────────────────────────────

  it('T11: una misma vinculación (id repetido) contabilizada una sola vez', () => {
    const r = calcularDesgloseDesignacion([
      vincId('vc-dup', 'REGULAR RENTADO'),
      vincId('vc-dup', 'REGULAR RENTADO'),  // duplicado técnico
    ]);
    expect(r.regular.cantidad).toBe(1);
    expect(r.regular.rentado).toBe(1);
    expect(r.totalDesignaciones).toBe(1);
  });

  // ── T12-T13: múltiples docentes ──────────────────────────────────────────

  it('T12: dos docentes diferentes con el mismo tipo → contabilizar ambas designaciones', () => {
    const r = calcularDesgloseDesignacion([
      vinc('REGULAR RENTADO'),   // docente A
      vinc('REGULAR RENTADO'),   // docente B
    ]);
    expect(r.regular.cantidad).toBe(2);
    expect(r.regular.rentado).toBe(2);
    expect(r.totalDesignaciones).toBe(2);
  });

  it('T13: un docente con Regular, Interino y Contratado → contabilizar todas las designaciones', () => {
    const r = calcularDesgloseDesignacion([
      vinc('REGULAR AD HONOREM'),
      vinc('INTERINO RENTADO'),
      vinc('CONTRATADO'),
    ]);
    expect(r.regular.cantidad).toBe(1);
    expect(r.interina.cantidad).toBe(1);
    expect(r.contratado.cantidad).toBe(1);
    expect(r.totalDesignaciones).toBe(3);
  });

  // ── T14-T17: alcance, estado y vigencia (manejados en el servicio) ───────

  it('T14: vinculación de otra carrera ya excluida por el filtro del servicio — utility no recibe filas extras', () => {
    // La exclusión de otra carrera ocurre en la query Prisma (carreraId filter).
    // Este test verifica que el utility solo procesa lo que recibe.
    const r = calcularDesgloseDesignacion([vinc('REGULAR RENTADO')]);
    expect(r.regular.cantidad).toBe(1);
    expect(r.totalDesignaciones).toBe(1);
  });

  it('T15: vinculación no aprobada excluida por el servicio → utility no recibe', () => {
    // Verificado en tests de integración del servicio (CP-DES tests).
    // Este test confirma que con input válido el resultado es correcto.
    const r = calcularDesgloseDesignacion([vinc('INTERINO AD HONOREM')]);
    expect(r.interina.cantidad).toBe(1);
  });

  it('T16: vinculación no vigente excluida por el servicio → utility no recibe', () => {
    const r = calcularDesgloseDesignacion([vinc('CONTRATADO')]);
    expect(r.contratado.cantidad).toBe(1);
  });

  it('T17: docente inactivo excluido por el servicio → utility no recibe', () => {
    const r = calcularDesgloseDesignacion([vinc('REGULAR RENTADO')]);
    expect(r.regular.cantidad).toBe(1);
  });

  // ── T18-T21: estados especiales ──────────────────────────────────────────

  it('T18: universo válido sin designaciones → todo cero', () => {
    const r = calcularDesgloseDesignacion([]);
    expect(r).toEqual({
      regular:    { cantidad: 0, porcentaje: 0, rentado: 0, adHonorem: 0 },
      interina:   { cantidad: 0, porcentaje: 0, rentado: 0, adHonorem: 0 },
      contratado: { cantidad: 0, porcentaje: 0 },
      totalDesignaciones: 0,
    });
  });

  it('T19: designación desconocida → no contabilizar, no lanzar excepción', () => {
    expect(() => calcularDesgloseDesignacion([vinc('ESPECIAL')])).not.toThrow();
    const r = calcularDesgloseDesignacion([vinc('ESPECIAL')]);
    expect(r.regular.cantidad).toBe(0);
    expect(r.interina.cantidad).toBe(0);
    expect(r.contratado.cantidad).toBe(0);
    expect(r.totalDesignaciones).toBe(0);
  });

  it('T20: designación con nombre nulo o vacío → tratamiento controlado', () => {
    expect(() => calcularDesgloseDesignacion([vincId('vc-1', '')])).not.toThrow();
    const r = calcularDesgloseDesignacion([vincId('vc-1', '')]);
    expect(r.totalDesignaciones).toBe(0);
  });

  it('T21: datos no disponibles (vacío) → no producir NaN ni Infinity', () => {
    const r = calcularDesgloseDesignacion([]);
    expect(Number.isFinite(r.regular.porcentaje)).toBe(true);
    expect(Number.isFinite(r.interina.porcentaje)).toBe(true);
    expect(Number.isFinite(r.contratado.porcentaje)).toBe(true);
    expect(r.regular.porcentaje).toBe(0);
  });

  // ── T22-T27: invariantes ─────────────────────────────────────────────────

  it('T22: regular.cantidad = rentado + adHonorem', () => {
    const r = calcularDesgloseDesignacion([
      vinc('REGULAR RENTADO'),
      vinc('REGULAR AD HONOREM'),
      vinc('REGULAR AD HONOREM'),
    ]);
    expect(r.regular.cantidad).toBe(r.regular.rentado + r.regular.adHonorem);
  });

  it('T23: interina.cantidad = rentado + adHonorem', () => {
    const r = calcularDesgloseDesignacion([
      vinc('INTERINO RENTADO'),
      vinc('INTERINO AD HONOREM'),
    ]);
    expect(r.interina.cantidad).toBe(r.interina.rentado + r.interina.adHonorem);
  });

  it('T24: totalDesignaciones = regular + interina + contratado', () => {
    const r = calcularDesgloseDesignacion([
      vinc('REGULAR RENTADO'),
      vinc('INTERINO AD HONOREM'),
      vinc('CONTRATADO'),
      vinc('REGULAR AD HONOREM'),
    ]);
    expect(r.totalDesignaciones).toBe(r.regular.cantidad + r.interina.cantidad + r.contratado.cantidad);
  });

  it('T25: denominador es totalDesignaciones, no totalDocentes', () => {
    // 2 vinculaciones del mismo tipo (mismo docente hipotético)
    const r = calcularDesgloseDesignacion([
      vinc('REGULAR AD HONOREM'),
      vinc('REGULAR AD HONOREM'),
    ]);
    // Denominador = 2 (designaciones), no 1 (docente)
    expect(r.regular.porcentaje).toBe(100);  // 2/2 = 100%
    expect(r.totalDesignaciones).toBe(2);
  });

  it('T26: suma de porcentajes ≈ 100 para universo completamente clasificado', () => {
    const r = calcularDesgloseDesignacion([
      vinc('REGULAR RENTADO'),
      vinc('REGULAR AD HONOREM'),
      vinc('INTERINO RENTADO'),
      vinc('INTERINO AD HONOREM'),
      vinc('CONTRATADO'),
      vinc('CONTRATADO'),
    ]);
    // 6 designaciones: R=2(33%), I=2(33%), C=2(33%) = 99% (redondeo)
    const sumaPct = r.regular.porcentaje + r.interina.porcentaje + r.contratado.porcentaje;
    expect(sumaPct).toBeGreaterThanOrEqual(99);
    expect(sumaPct).toBeLessThanOrEqual(101);
  });

  it('T27: ninguna categoría supera el total de designaciones', () => {
    const r = calcularDesgloseDesignacion([
      vinc('REGULAR RENTADO'),
      vinc('REGULAR AD HONOREM'),
      vinc('INTERINO RENTADO'),
    ]);
    expect(r.regular.cantidad).toBeLessThanOrEqual(r.totalDesignaciones);
    expect(r.interina.cantidad).toBeLessThanOrEqual(r.totalDesignaciones);
    expect(r.contratado.cantidad).toBeLessThanOrEqual(r.totalDesignaciones);
  });

  // ── T28: caso funcional real INGENIERÍA INDUSTRIAL ────────────────────────

  it('T28: INGENIERÍA INDUSTRIAL — total=6, Regular=4(RR=1,RAH=3), Interino=1(IR=1,IAH=0), Contratado=1', () => {
    // INDUSTRIAL PROFE: 2×RAH (Matemática I + Gestión Producción I)
    // PROFE NUEVO: RAH (Análisis Numérico) + RR (Economía General) + C (Matemática I) + IR (Electrotecnia)
    const vincs: DocenteConDesignacion[] = [
      vincId('b0065a1b', 'INTERINO RENTADO'),    // PROFE NUEVO — Electrotecnia
      vincId('1903e200', 'REGULAR RENTADO'),      // PROFE NUEVO — Economía General
      vincId('a4619c5a', 'REGULAR AD HONOREM'),   // INDUSTRIAL PROFE — Matemática I
      vincId('9cc69dbb', 'CONTRATADO'),           // PROFE NUEVO — Matemática I
      vincId('0116a3c4', 'REGULAR AD HONOREM'),   // PROFE NUEVO — Análisis Numérico
      vincId('aaa93d7a', 'REGULAR AD HONOREM'),   // INDUSTRIAL PROFE — Gestión Producción I
    ];
    const r = calcularDesgloseDesignacion(vincs);
    expect(r.totalDesignaciones).toBe(6);
    expect(r.regular.cantidad).toBe(4);
    expect(r.regular.rentado).toBe(1);
    expect(r.regular.adHonorem).toBe(3);
    expect(r.interina.cantidad).toBe(1);
    expect(r.interina.rentado).toBe(1);
    expect(r.interina.adHonorem).toBe(0);
    expect(r.contratado.cantidad).toBe(1);
    // Porcentajes: 4/6=67%, 1/6=17%, 1/6=17%
    expect(r.regular.porcentaje).toBe(67);
    expect(r.interina.porcentaje).toBe(17);
    expect(r.contratado.porcentaje).toBe(17);
  });

  // ── T29-T32: DTO y regresión ─────────────────────────────────────────────

  it('T29: el resultado contiene todos los campos del DTO', () => {
    const r = calcularDesgloseDesignacion([vinc('REGULAR RENTADO')]);
    expect(r).toMatchObject({
      regular:    { cantidad: expect.any(Number), porcentaje: expect.any(Number), rentado: expect.any(Number), adHonorem: expect.any(Number) },
      interina:   { cantidad: expect.any(Number), porcentaje: expect.any(Number), rentado: expect.any(Number), adHonorem: expect.any(Number) },
      contratado: { cantidad: expect.any(Number), porcentaje: expect.any(Number) },
      totalDesignaciones: expect.any(Number),
    });
  });

  it('T30: normalización case/trim — minúsculas y espacios extra se normalizan', () => {
    const r = calcularDesgloseDesignacion([
      vincId('vc-1', '  regular rentado  '),
      vincId('vc-2', 'INTERINO AD HONOREM'),
    ]);
    expect(r.regular.rentado).toBe(1);
    expect(r.interina.adHonorem).toBe(1);
    expect(r.totalDesignaciones).toBe(2);
  });

  it('T31: array vacío — totalDesignaciones=0, porcentajes=0 (sin NaN ni división por cero)', () => {
    const r = calcularDesgloseDesignacion([]);
    expect(r.totalDesignaciones).toBe(0);
    expect(r.regular.porcentaje).toBe(0);
    expect(r.interina.porcentaje).toBe(0);
    expect(r.contratado.porcentaje).toBe(0);
    expect(Number.isNaN(r.regular.porcentaje)).toBe(false);
  });

  it('T32: designaciones conocidas mezcladas con desconocidas — solo conocidas suman a totalDesignaciones', () => {
    const r = calcularDesgloseDesignacion([
      vinc('REGULAR RENTADO'),
      vinc('ESPECIAL INVESTIGACION'),  // desconocida
      vinc('CONTRATADO'),
    ]);
    expect(r.totalDesignaciones).toBe(2);  // solo RR + C
    expect(r.regular.rentado).toBe(1);
    expect(r.contratado.cantidad).toBe(1);
  });
});

// ── Regresión MOD-AUT-CP-DES-03 — denominador correcto en porcentajes ─────────

describe('calcularDesgloseDesignacion — regresión MOD-AUT-CP-DES-03', () => {

  it('T-R01: 4 regulares / 6 totales → porcentaje=67, NUNCA 200 (que sería n/totalDocentes×100)', () => {
    // Reproduce el defecto observado: totalDocentes=2, totalDesignaciones=6.
    // Con el denominador correcto (6): 4/6×100 = 66.6→67.
    // Con el denominador incorrecto (2): 4/2×100 = 200. ← defecto.
    const r = calcularDesgloseDesignacion([
      vincId('b0065a1b', 'INTERINO RENTADO'),
      vincId('1903e200', 'REGULAR RENTADO'),
      vincId('a4619c5a', 'REGULAR AD HONOREM'),
      vincId('9cc69dbb', 'CONTRATADO'),
      vincId('0116a3c4', 'REGULAR AD HONOREM'),
      vincId('aaa93d7a', 'REGULAR AD HONOREM'),
    ]);
    expect(r.totalDesignaciones).toBe(6);     // denominador correcto
    expect(r.regular.porcentaje).toBe(67);    // 4/6 → 67, no 200
    expect(r.regular.porcentaje).toBeLessThanOrEqual(100);
  });

  it('T-R02: ninguna categoría supera 100% en universo válido', () => {
    const r = calcularDesgloseDesignacion([
      vinc('REGULAR RENTADO'),
      vinc('REGULAR AD HONOREM'),
      vinc('REGULAR AD HONOREM'),
      vinc('REGULAR AD HONOREM'),
      vinc('INTERINO RENTADO'),
      vinc('CONTRATADO'),
    ]);
    expect(r.regular.porcentaje).toBeLessThanOrEqual(100);
    expect(r.interina.porcentaje).toBeLessThanOrEqual(100);
    expect(r.contratado.porcentaje).toBeLessThanOrEqual(100);
  });

  it('T-R03: categoría única → porcentaje=100', () => {
    const r = calcularDesgloseDesignacion([vinc('REGULAR RENTADO'), vinc('REGULAR RENTADO')]);
    expect(r.regular.porcentaje).toBe(100);
    expect(r.interina.porcentaje).toBe(0);
    expect(r.contratado.porcentaje).toBe(0);
  });

  it('T-R04: suma sin redondear = 1 exacto (tolerancia flotante)', () => {
    const vincs = [
      vinc('REGULAR RENTADO'),
      vinc('REGULAR AD HONOREM'),
      vinc('REGULAR AD HONOREM'),
      vinc('REGULAR AD HONOREM'),
      vinc('INTERINO RENTADO'),
      vinc('CONTRATADO'),
    ];
    const r = calcularDesgloseDesignacion(vincs);
    const total = r.totalDesignaciones;
    const sumFraccion =
      r.regular.cantidad  / total +
      r.interina.cantidad / total +
      r.contratado.cantidad / total;
    expect(sumFraccion).toBeCloseTo(1, 10);
  });

  it('T-R05: sin designaciones — porcentajes=0, sin NaN ni Infinity', () => {
    const r = calcularDesgloseDesignacion([]);
    [r.regular.porcentaje, r.interina.porcentaje, r.contratado.porcentaje].forEach(p => {
      expect(p).toBe(0);
      expect(Number.isFinite(p)).toBe(true);
    });
  });
});
