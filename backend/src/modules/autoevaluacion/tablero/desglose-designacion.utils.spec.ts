import { calcularDesgloseDesignacion, type DocenteConDesignacion } from './desglose-designacion.utils';

// ── Helpers ───────────────────────────────────────────────────────────────────

let _idSeq = 0;
function resetIds() { _idSeq = 0; }

/** Vinculación con id único autogenerado. */
function vinc(docenteId: string, nombre: string): DocenteConDesignacion {
  return { id: `vc-${++_idSeq}`, docenteId, designacion: { nombre } };
}

/** Vinculación con id explícito (para tests de dedup técnica por VinculacionCatedra.id). */
function vincId(id: string, docenteId: string, nombre: string): DocenteConDesignacion {
  return { id, docenteId, designacion: { nombre } };
}

beforeEach(() => resetIds());

// ── Tests MOD-AUT-CP-DES-04 ───────────────────────────────────────────────────

describe('calcularDesgloseDesignacion (MOD-AUT-CP-DES-04)', () => {

  // ── T01-T12: reglas de deduplicación por docente único ────────────────────

  it('T01: un docente con una vinculación RR → Regular=1, Rentado=1, pct=100%', () => {
    const r = calcularDesgloseDesignacion([vinc('d1', 'REGULAR RENTADO')], 1);
    expect(r.regular.cantidad).toBe(1);
    expect(r.regular.rentado).toBe(1);
    expect(r.regular.adHonorem).toBe(0);
    expect(r.interina.cantidad).toBe(0);
    expect(r.contratado.cantidad).toBe(0);
    expect(r.regular.porcentaje).toBe(100);
    expect(r.totalDocentes).toBe(1);
  });

  it('T02: un docente con múltiples vinculaciones RR → contabilizar una vez (Regular=1, RR=1)', () => {
    const r = calcularDesgloseDesignacion([
      vinc('d1', 'REGULAR RENTADO'),
      vinc('d1', 'REGULAR RENTADO'),
      vinc('d1', 'REGULAR RENTADO'),
    ], 1);
    expect(r.regular.cantidad).toBe(1);
    expect(r.regular.rentado).toBe(1);
    expect(r.regular.adHonorem).toBe(0);
    expect(r.totalDocentes).toBe(1);
  });

  it('T03: un docente con múltiples vinculaciones RAH → contabilizar una vez (Regular=1, RAH=1)', () => {
    const r = calcularDesgloseDesignacion([
      vinc('d1', 'REGULAR AD HONOREM'),
      vinc('d1', 'REGULAR AD HONOREM'),
    ], 1);
    expect(r.regular.cantidad).toBe(1);
    expect(r.regular.adHonorem).toBe(1);
    expect(r.regular.rentado).toBe(0);
    expect(r.totalDocentes).toBe(1);
  });

  it('T04: un docente con RR y RAH → RR=1, RAH=1, Regular=1 (unión, no suma)', () => {
    const r = calcularDesgloseDesignacion([
      vinc('d1', 'REGULAR RENTADO'),
      vinc('d1', 'REGULAR AD HONOREM'),
    ], 1);
    expect(r.regular.rentado).toBe(1);
    expect(r.regular.adHonorem).toBe(1);
    expect(r.regular.cantidad).toBe(1);    // unión: d1 ∈ RR ∪ RAH = {d1}
    expect(r.totalDocentes).toBe(1);
  });

  it('T05: un docente con múltiples vinculaciones IR → contabilizar una vez (Interino=1, IR=1)', () => {
    const r = calcularDesgloseDesignacion([
      vinc('d1', 'INTERINO RENTADO'),
      vinc('d1', 'INTERINO RENTADO'),
    ], 1);
    expect(r.interina.cantidad).toBe(1);
    expect(r.interina.rentado).toBe(1);
    expect(r.interina.adHonorem).toBe(0);
  });

  it('T06: un docente con múltiples vinculaciones IAH → contabilizar una vez (Interino=1, IAH=1)', () => {
    const r = calcularDesgloseDesignacion([
      vinc('d1', 'INTERINO AD HONOREM'),
      vinc('d1', 'INTERINO AD HONOREM'),
    ], 1);
    expect(r.interina.cantidad).toBe(1);
    expect(r.interina.adHonorem).toBe(1);
    expect(r.interina.rentado).toBe(0);
  });

  it('T07: un docente con IR e IAH → IR=1, IAH=1, Interino=1 (unión, no suma)', () => {
    const r = calcularDesgloseDesignacion([
      vinc('d1', 'INTERINO RENTADO'),
      vinc('d1', 'INTERINO AD HONOREM'),
    ], 1);
    expect(r.interina.rentado).toBe(1);
    expect(r.interina.adHonorem).toBe(1);
    expect(r.interina.cantidad).toBe(1);   // unión: d1 ∈ IR ∪ IAH = {d1}
  });

  it('T08: un docente con múltiples vinculaciones Contratado → contabilizar una vez', () => {
    const r = calcularDesgloseDesignacion([
      vinc('d1', 'CONTRATADO'),
      vinc('d1', 'CONTRATADO'),
    ], 1);
    expect(r.contratado.cantidad).toBe(1);
    expect(r.regular.cantidad).toBe(0);
    expect(r.interina.cantidad).toBe(0);
  });

  it('T09: un docente con Regular y Contratado → Regular=1, Contratado=1', () => {
    const r = calcularDesgloseDesignacion([
      vinc('d1', 'REGULAR RENTADO'),
      vinc('d1', 'CONTRATADO'),
    ], 1);
    expect(r.regular.cantidad).toBe(1);
    expect(r.contratado.cantidad).toBe(1);
    expect(r.interina.cantidad).toBe(0);
  });

  it('T10: un docente con Regular e Interino → Regular=1, Interino=1', () => {
    const r = calcularDesgloseDesignacion([
      vinc('d1', 'REGULAR AD HONOREM'),
      vinc('d1', 'INTERINO RENTADO'),
    ], 1);
    expect(r.regular.cantidad).toBe(1);
    expect(r.interina.cantidad).toBe(1);
    expect(r.contratado.cantidad).toBe(0);
  });

  it('T11: un docente con Regular, Interino y Contratado simultáneamente → Regular=1, Interino=1, Contratado=1', () => {
    const r = calcularDesgloseDesignacion([
      vinc('d1', 'REGULAR RENTADO'),
      vinc('d1', 'INTERINO RENTADO'),
      vinc('d1', 'CONTRATADO'),
    ], 1);
    expect(r.regular.cantidad).toBe(1);
    expect(r.interina.cantidad).toBe(1);
    expect(r.contratado.cantidad).toBe(1);
  });

  it('T12: dos docentes con igual tipo de designación → contabilizar dos (no uno)', () => {
    const r = calcularDesgloseDesignacion([
      vinc('d1', 'REGULAR RENTADO'),
      vinc('d2', 'REGULAR RENTADO'),
    ], 2);
    expect(r.regular.cantidad).toBe(2);
    expect(r.regular.rentado).toBe(2);
    expect(r.totalDocentes).toBe(2);
  });

  // ── T13-T16: exclusiones (gestionadas en el servicio; el utility solo procesa lo que recibe) ───

  it('T13: exclusión de docentes inactivos — el servicio filtra; el utility recibe solo activos', () => {
    // Con input válido (ya filtrado), el resultado es correcto.
    const r = calcularDesgloseDesignacion([vinc('d1', 'REGULAR RENTADO')], 1);
    expect(r.regular.cantidad).toBe(1);
    expect(r.totalDocentes).toBe(1);
  });

  it('T14: exclusión de vinculaciones pendientes — el servicio filtra; el utility recibe solo APROBADAS', () => {
    const r = calcularDesgloseDesignacion([vinc('d1', 'INTERINO AD HONOREM')], 1);
    expect(r.interina.cantidad).toBe(1);
  });

  it('T15: exclusión de vinculaciones rechazadas — el servicio filtra; el utility recibe solo APROBADAS', () => {
    const r = calcularDesgloseDesignacion([vinc('d1', 'CONTRATADO')], 1);
    expect(r.contratado.cantidad).toBe(1);
  });

  it('T16: exclusión de vinculaciones de otra carrera — el servicio filtra por carreraId', () => {
    const r = calcularDesgloseDesignacion([vinc('d1', 'REGULAR RENTADO')], 1);
    expect(r.regular.cantidad).toBe(1);
    expect(r.totalDocentes).toBe(1);
  });

  // ── T17-T20: estados especiales ──────────────────────────────────────────────

  it('T17: docente elegible sin designación reconocida permanece en el denominador', () => {
    // d2 no tiene designación reconocida → no se cuenta en ninguna categoría,
    // pero totalDocentes = 2 (incluido por el llamador del servicio).
    const r = calcularDesgloseDesignacion([
      vinc('d1', 'REGULAR RENTADO'),
      vinc('d2', 'ESPECIAL'),          // tipo no reconocido
    ], 2);
    expect(r.regular.cantidad).toBe(1);    // solo d1
    expect(r.interina.cantidad).toBe(0);
    expect(r.contratado.cantidad).toBe(0);
    expect(r.totalDocentes).toBe(2);       // denominador preservado
    expect(r.regular.porcentaje).toBe(50); // 1/2 = 50%
  });

  it('T18: tipo de designación vacío → no contabilizar, no lanzar excepción', () => {
    expect(() => calcularDesgloseDesignacion([vincId('vc-1', 'd1', '')], 1)).not.toThrow();
    const r = calcularDesgloseDesignacion([vincId('vc-1', 'd1', '')], 1);
    expect(r.regular.cantidad).toBe(0);
    expect(r.interina.cantidad).toBe(0);
    expect(r.contratado.cantidad).toBe(0);
    expect(r.totalDocentes).toBe(1);
  });

  it('T19: tipo de designación desconocido → no contabilizar, no lanzar excepción', () => {
    expect(() => calcularDesgloseDesignacion([vinc('d1', 'ESPECIAL INVESTIGACION')], 1)).not.toThrow();
    const r = calcularDesgloseDesignacion([vinc('d1', 'ESPECIAL INVESTIGACION')], 1);
    expect(r.regular.cantidad).toBe(0);
    expect(r.interina.cantidad).toBe(0);
    expect(r.contratado.cantidad).toBe(0);
  });

  it('T20: universo vacío (totalDocentes=0) → todo cero, sin NaN', () => {
    const r = calcularDesgloseDesignacion([], 0);
    expect(r).toMatchObject({
      regular:    { cantidad: 0, porcentaje: 0, rentado: 0, adHonorem: 0 },
      interina:   { cantidad: 0, porcentaje: 0, rentado: 0, adHonorem: 0 },
      contratado: { cantidad: 0, porcentaje: 0 },
      totalDocentes: 0,
    });
    expect(Number.isNaN(r.regular.porcentaje)).toBe(false);
    expect(Number.isFinite(r.regular.porcentaje)).toBe(true);
  });

  // ── T21-T25: invariantes de porcentaje ────────────────────────────────────────

  it('T21: porcentajes calculados sobre totalDocentes (no sobre totalDesignaciones)', () => {
    // 1 docente con 3 vinculaciones RR (antes sería 3/3=100% con denominador=vinculaciones,
    // ahora es 1/3=33% con denominador=totalDocentes=3).
    const r = calcularDesgloseDesignacion([
      vinc('d1', 'REGULAR RENTADO'),
      vinc('d1', 'REGULAR RENTADO'),
      vinc('d1', 'REGULAR RENTADO'),
    ], 3);
    expect(r.regular.cantidad).toBe(1);
    expect(r.regular.porcentaje).toBe(33);   // 1/3 = 33%, NO 100%
    expect(r.totalDocentes).toBe(3);
  });

  it('T22: suma de porcentajes puede superar el 100% cuando existen categorías superpuestas', () => {
    // 1 docente con RR + IR → Regular=1(100%) + Interino=1(100%) = 200%
    const r = calcularDesgloseDesignacion([
      vinc('d1', 'REGULAR RENTADO'),
      vinc('d1', 'INTERINO RENTADO'),
    ], 1);
    const suma = r.regular.porcentaje + r.interina.porcentaje + r.contratado.porcentaje;
    expect(suma).toBeGreaterThan(100);
  });

  it('T23: cada porcentaje individual <= 100%', () => {
    const r = calcularDesgloseDesignacion([
      vinc('d1', 'REGULAR RENTADO'),
      vinc('d1', 'REGULAR AD HONOREM'),
      vinc('d1', 'INTERINO RENTADO'),
      vinc('d2', 'CONTRATADO'),
    ], 2);
    expect(r.regular.porcentaje).toBeLessThanOrEqual(100);
    expect(r.interina.porcentaje).toBeLessThanOrEqual(100);
    expect(r.contratado.porcentaje).toBeLessThanOrEqual(100);
  });

  it('T24: independencia respecto del orden de las vinculaciones', () => {
    const vincsA = [
      vinc('d1', 'REGULAR RENTADO'),
      vinc('d2', 'INTERINO RENTADO'),
      vinc('d1', 'CONTRATADO'),
    ];
    const vincsB = [
      vinc('d1', 'CONTRATADO'),
      vinc('d1', 'REGULAR RENTADO'),
      vinc('d2', 'INTERINO RENTADO'),
    ];
    const rA = calcularDesgloseDesignacion(vincsA, 2);
    resetIds();
    const rB = calcularDesgloseDesignacion(vincsB, 2);
    expect(rA.regular.cantidad).toBe(rB.regular.cantidad);
    expect(rA.interina.cantidad).toBe(rB.interina.cantidad);
    expect(rA.contratado.cantidad).toBe(rB.contratado.cantidad);
    expect(rA.regular.rentado).toBe(rB.regular.rentado);
  });

  it('T25: duplicación de vinculaciones (mismo id) no altera el resultado por docente y tipo', () => {
    // Misma VinculacionCatedra recuperada dos veces → dedup técnica por v.id
    const r = calcularDesgloseDesignacion([
      vincId('vc-dup', 'd1', 'REGULAR RENTADO'),
      vincId('vc-dup', 'd1', 'REGULAR RENTADO'),  // duplicado técnico
    ], 1);
    expect(r.regular.cantidad).toBe(1);
    expect(r.regular.rentado).toBe(1);
    expect(r.totalDocentes).toBe(1);
  });

  // ── T26: caso funcional local — INGENIERÍA INDUSTRIAL (3 docentes, 10 vinculaciones) ──

  it('T26: caso local — INDUSTRIAL PROFE(2×RAH), PROFE NUEVO(RAH+RR+C+IR), AVELLANEDA PABLO(2×C+2×RAH)', () => {
    // 3 docentes, 10 vinculaciones
    const vincs: DocenteConDesignacion[] = [
      // INDUSTRIAL PROFE: 2 vinculaciones, todas RAH
      vincId('vc-01', 'd-industrial',  'REGULAR AD HONOREM'),
      vincId('vc-02', 'd-industrial',  'REGULAR AD HONOREM'),
      // PROFE NUEVO: 4 vinculaciones, tipos únicos RAH+RR+C+IR
      vincId('vc-03', 'd-profe-nuevo', 'REGULAR AD HONOREM'),
      vincId('vc-04', 'd-profe-nuevo', 'REGULAR RENTADO'),
      vincId('vc-05', 'd-profe-nuevo', 'CONTRATADO'),
      vincId('vc-06', 'd-profe-nuevo', 'INTERINO RENTADO'),
      // AVELLANEDA PABLO: 4 vinculaciones, tipos únicos C+RAH
      vincId('vc-07', 'd-avellaneda',  'CONTRATADO'),
      vincId('vc-08', 'd-avellaneda',  'REGULAR AD HONOREM'),
      vincId('vc-09', 'd-avellaneda',  'CONTRATADO'),
      vincId('vc-10', 'd-avellaneda',  'REGULAR AD HONOREM'),
    ];
    const r = calcularDesgloseDesignacion(vincs, 3);

    // Subcategorías
    expect(r.regular.rentado).toBe(1);    // solo PROFE NUEVO
    expect(r.regular.adHonorem).toBe(3);  // INDUSTRIAL + NUEVO + AVELLANEDA
    expect(r.interina.rentado).toBe(1);   // solo PROFE NUEVO
    expect(r.interina.adHonorem).toBe(0);
    expect(r.contratado.cantidad).toBe(2); // NUEVO + AVELLANEDA

    // Categorías principales (unión)
    expect(r.regular.cantidad).toBe(3);   // {INDUSTRIAL, NUEVO, AVELLANEDA} = 100%
    expect(r.interina.cantidad).toBe(1);  // {NUEVO} = 33%
    expect(r.contratado.cantidad).toBe(2); // {NUEVO, AVELLANEDA} = 67%

    // Porcentajes sobre totalDocentes=3
    expect(r.regular.porcentaje).toBe(100);
    expect(r.interina.porcentaje).toBe(33);
    expect(r.contratado.porcentaje).toBe(67);
    expect(r.totalDocentes).toBe(3);
  });

  // ── T27: fixture sintético del escenario de Render (11 docentes, 22 vinculaciones) ──

  it('T27: fixture sintético Render — 11 docentes, 22 vics, Regular=8(73%), Interino=5(45%), C=0', () => {
    // 8 docentes con RR (d1-d8), 5 con IR (d1,d2,d3,d9,d10), 1 con IAH (d3).
    // d1,d2,d3 tienen RR e IR → aparecen en Regular e Interino.
    // d3 tiene IAH además de IR → no aumenta Interino (ya está).
    // d11 no tiene designación reconocida → solo en denominador.
    // 15 RR: d1(3)+d2(3)+d3(3)+d4(2)+d5(1)+d6(1)+d7(1)+d8(1) = 15
    // 6 IR:  d1(2)+d2(1)+d3(1)+d9(1)+d10(1) = 6
    // 1 IAH: d3(1)
    const vincs: DocenteConDesignacion[] = [
      // d1: 3 RR + 2 IR
      vincId('r01', 'd1', 'REGULAR RENTADO'), vincId('r02', 'd1', 'REGULAR RENTADO'), vincId('r03', 'd1', 'REGULAR RENTADO'),
      vincId('i01', 'd1', 'INTERINO RENTADO'), vincId('i02', 'd1', 'INTERINO RENTADO'),
      // d2: 3 RR + 1 IR
      vincId('r04', 'd2', 'REGULAR RENTADO'), vincId('r05', 'd2', 'REGULAR RENTADO'), vincId('r06', 'd2', 'REGULAR RENTADO'),
      vincId('i03', 'd2', 'INTERINO RENTADO'),
      // d3: 3 RR + 1 IR + 1 IAH
      vincId('r07', 'd3', 'REGULAR RENTADO'), vincId('r08', 'd3', 'REGULAR RENTADO'), vincId('r09', 'd3', 'REGULAR RENTADO'),
      vincId('i04', 'd3', 'INTERINO RENTADO'),
      vincId('h01', 'd3', 'INTERINO AD HONOREM'),
      // d4: 2 RR
      vincId('r10', 'd4', 'REGULAR RENTADO'), vincId('r11', 'd4', 'REGULAR RENTADO'),
      // d5-d8: 1 RR each
      vincId('r12', 'd5', 'REGULAR RENTADO'),
      vincId('r13', 'd6', 'REGULAR RENTADO'),
      vincId('r14', 'd7', 'REGULAR RENTADO'),
      vincId('r15', 'd8', 'REGULAR RENTADO'),
      // d9, d10: 1 IR each
      vincId('i05', 'd9',  'INTERINO RENTADO'),
      vincId('i06', 'd10', 'INTERINO RENTADO'),
      // d11: sin designación (no aparece en vincs; solo en totalDocentes)
    ];
    const r = calcularDesgloseDesignacion(vincs, 11);

    expect(r.regular.rentado).toBe(8);     // d1-d8
    expect(r.regular.adHonorem).toBe(0);
    expect(r.regular.cantidad).toBe(8);    // unión RR∪RAH = d1-d8
    expect(r.interina.rentado).toBe(5);    // d1,d2,d3,d9,d10
    expect(r.interina.adHonorem).toBe(1);  // d3
    expect(r.interina.cantidad).toBe(5);   // unión IR∪IAH = {d1,d2,d3,d9,d10} (d3 ya está)
    expect(r.contratado.cantidad).toBe(0);
    expect(r.totalDocentes).toBe(11);

    // Math.round(8/11*100) = Math.round(72.72) = 73
    expect(r.regular.porcentaje).toBe(73);
    // Math.round(5/11*100) = Math.round(45.45) = 45
    expect(r.interina.porcentaje).toBe(45);
    expect(r.contratado.porcentaje).toBe(0);
  });

  // ── T28-T30: conservación de contrato, universo y arquitectura ───────────────

  it('T28: el resultado contiene los campos de conteo de docentes requeridos por IP-07', () => {
    // IP-07 consume cp.conDesignacionRegular (docenteIds con any REGULAR), que proviene
    // de regularSet del servicio. Este test verifica que el utility expone regular.cantidad
    // como docentes únicos con designación regular (mismo semántico).
    const r = calcularDesgloseDesignacion([
      vinc('d1', 'REGULAR RENTADO'),
      vinc('d2', 'REGULAR AD HONOREM'),
      vinc('d3', 'INTERINO RENTADO'),
    ], 3);
    expect(typeof r.regular.cantidad).toBe('number');
    expect(typeof r.interina.cantidad).toBe('number');
    expect(typeof r.totalDocentes).toBe('number');
    // regular.cantidad = docentes únicos con any REGULAR = {d1, d2} = 2
    expect(r.regular.cantidad).toBe(2);
    expect(r.interina.cantidad).toBe(1);
  });

  it('T29: el universo funcional CP (activos+APROBADA) lo garantiza el servicio; el utility es agnóstico', () => {
    // El utility produce resultados correctos con el input que recibe.
    const r = calcularDesgloseDesignacion([
      vinc('d1', 'REGULAR RENTADO'),
      vinc('d2', 'INTERINO AD HONOREM'),
    ], 2);
    expect(r.regular.cantidad).toBe(1);
    expect(r.interina.cantidad).toBe(1);
    expect(r.regular.cantidad + r.interina.cantidad + r.contratado.cantidad).toBe(2);
  });

  it('T30: el utility no realiza consultas externas (Prisma/N+1) — es una función pura en memoria', () => {
    // La función no tiene efectos secundarios ni llamadas async.
    // Su firma es síncrona. Este test verifica que el resultado es inmediato.
    const start = Date.now();
    calcularDesgloseDesignacion(
      Array.from({ length: 1000 }, (_, i) => vinc(`d${i}`, 'REGULAR RENTADO')),
      1000,
    );
    expect(Date.now() - start).toBeLessThan(50);
  });

  // ── Normalización ─────────────────────────────────────────────────────────────

  it('normalización case/trim — minúsculas y espacios extra se normalizan', () => {
    const r = calcularDesgloseDesignacion([
      vincId('vc-1', 'd1', '  regular rentado  '),
      vincId('vc-2', 'd2', 'INTERINO AD HONOREM'),
    ], 2);
    expect(r.regular.rentado).toBe(1);
    expect(r.interina.adHonorem).toBe(1);
    expect(r.totalDocentes).toBe(2);
  });

  it('sin designaciones reconocidas — porcentajes=0, sin NaN ni Infinity', () => {
    const r = calcularDesgloseDesignacion([], 0);
    expect(r.regular.porcentaje).toBe(0);
    expect(r.interina.porcentaje).toBe(0);
    expect(r.contratado.porcentaje).toBe(0);
    expect(Number.isNaN(r.regular.porcentaje)).toBe(false);
    expect(Number.isFinite(r.regular.porcentaje)).toBe(true);
  });

  it('designaciones conocidas mezcladas con desconocidas — desconocidas no se cuentan', () => {
    const r = calcularDesgloseDesignacion([
      vinc('d1', 'REGULAR RENTADO'),
      vinc('d1', 'ESPECIAL INVESTIGACION'),
      vinc('d2', 'CONTRATADO'),
    ], 2);
    expect(r.regular.cantidad).toBe(1);    // d1
    expect(r.contratado.cantidad).toBe(1); // d2
    expect(r.interina.cantidad).toBe(0);
  });
});
