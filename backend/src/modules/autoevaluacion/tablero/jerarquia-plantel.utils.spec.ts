import { calcularJerarquiaPlantel, CargoParaJerarquia } from './jerarquia-plantel.utils';

function c(docenteId: string, cargoId: string, nombre: string, des = 'REGULAR RENTADO'): CargoParaJerarquia {
  return { docenteId, cargoId, cargo: { nombre }, designacion: { nombre: des } };
}

describe('calcularJerarquiaPlantel', () => {

  // ── T01-T05: clasificación básica ────────────────────────────────────────────

  it('T01: lista vacía → todos ceros y arrays vacíos', () => {
    const r = calcularJerarquiaPlantel([]);
    expect(r.totalProfesores).toBe(0);
    expect(r.totalAuxiliares).toBe(0);
    expect(r.otros).toBe(0);
    expect(r.profesores).toHaveLength(0);
    expect(r.auxiliares).toHaveLength(0);
  });

  it('T02: 1 docente TITULAR → totalProfesores=1, totalAuxiliares=0, otros=0', () => {
    const r = calcularJerarquiaPlantel([c('d-1', 'cg-1', 'PROFESOR TITULAR')]);
    expect(r.totalProfesores).toBe(1);
    expect(r.totalAuxiliares).toBe(0);
    expect(r.otros).toBe(0);
  });

  it('T03: 1 docente JTP → totalProfesores=0, totalAuxiliares=1, otros=0', () => {
    const r = calcularJerarquiaPlantel([c('d-1', 'cg-1', 'JTP')]);
    expect(r.totalProfesores).toBe(0);
    expect(r.totalAuxiliares).toBe(1);
    expect(r.otros).toBe(0);
  });

  it('T04: cargo desconocido → otros=1, no P ni A', () => {
    const r = calcularJerarquiaPlantel([c('d-1', 'cg-1', 'INVESTIGADOR')]);
    expect(r.otros).toBe(1);
    expect(r.totalProfesores).toBe(0);
    expect(r.totalAuxiliares).toBe(0);
  });

  it('T05: OTROS → otros=1, NO Auxiliar (alineado con IP-08, difiere de jerarquía vieja)', () => {
    const r = calcularJerarquiaPlantel([c('d-1', 'cg-1', 'OTROS')]);
    expect(r.otros).toBe(1);
    expect(r.totalAuxiliares).toBe(0);
    expect(r.profesores).toHaveLength(0);
    expect(r.auxiliares).toHaveLength(0);
  });

  // ── T06-T10: deduplicación (docenteId, cargoId) ──────────────────────────────

  it('T06: 1 docente con mismo cargoId en 2 materias → totalProfesores=1 (dedup)', () => {
    const r = calcularJerarquiaPlantel([
      c('d-1', 'cg-1', 'PROFESOR TITULAR'),
      c('d-1', 'cg-1', 'PROFESOR TITULAR'),
    ]);
    expect(r.totalProfesores).toBe(1);
  });

  it('T07: mismo docente+cargoId deduplicado → profesores[0].cargos=1', () => {
    const r = calcularJerarquiaPlantel([
      c('d-1', 'cg-1', 'PROFESOR TITULAR'),
      c('d-1', 'cg-1', 'PROFESOR TITULAR'),
      c('d-1', 'cg-1', 'PROFESOR TITULAR'),
    ]);
    expect(r.profesores).toHaveLength(1);
    expect(r.profesores[0].cargos).toBe(1);
  });

  it('T08: 1 docente con 2 cargoIds distintos → ambos contados', () => {
    const r = calcularJerarquiaPlantel([
      c('d-1', 'cg-1', 'PROFESOR TITULAR'),
      c('d-1', 'cg-2', 'JTP'),
    ]);
    expect(r.totalProfesores).toBe(1);
    expect(r.totalAuxiliares).toBe(1);
  });

  it('T09: 2 docentes con mismo cargo (distintos docenteIds) → totalProfesores=2', () => {
    const r = calcularJerarquiaPlantel([
      c('d-1', 'cg-1', 'ADJUNTO'),
      c('d-2', 'cg-1', 'ADJUNTO'),
    ]);
    expect(r.totalProfesores).toBe(2);
  });

  it('T10: dedup no confunde docentes distintos con mismo cargoId', () => {
    const r = calcularJerarquiaPlantel([
      c('d-1', 'cg-1', 'PROFESOR TITULAR'),
      c('d-2', 'cg-1', 'PROFESOR TITULAR'),
      c('d-3', 'cg-1', 'PROFESOR TITULAR'),
    ]);
    expect(r.totalProfesores).toBe(3);
    expect(r.profesores[0].cargos).toBe(3);
  });

  // ── T11-T15: casos combinados ────────────────────────────────────────────────

  it('T11: 1P + 1A + 1otros → totales correctos', () => {
    const r = calcularJerarquiaPlantel([
      c('d-1', 'cg-1', 'ADJUNTO'),
      c('d-2', 'cg-2', 'AYUDANTE GRADUADO'),
      c('d-3', 'cg-3', 'INVESTIGADOR'),
    ]);
    expect(r.totalProfesores).toBe(1);
    expect(r.totalAuxiliares).toBe(1);
    expect(r.otros).toBe(1);
  });

  it('T12: duplicado exacto (misma fila repetida) → contado 1 vez', () => {
    const fila = c('d-1', 'cg-1', 'ADJUNTO');
    const r = calcularJerarquiaPlantel([fila, fila, fila]);
    expect(r.totalProfesores).toBe(1);
    expect(r.profesores[0].cargos).toBe(1);
  });

  it('T13: totalProfesores + totalAuxiliares + otros = triples únicos (docenteId, cargoId, tipoDesignacion)', () => {
    const r = calcularJerarquiaPlantel([
      c('d-1', 'cg-1', 'TITULAR'),
      c('d-1', 'cg-1', 'TITULAR'),  // dup
      c('d-1', 'cg-2', 'JTP'),
      c('d-2', 'cg-3', 'INVESTIGADOR'),
    ]);
    const totalPares = r.totalProfesores + r.totalAuxiliares + r.otros;
    expect(totalPares).toBe(3); // d1/cg1, d1/cg2, d2/cg3
  });

  it('T14: profesores array no contiene cargos auxiliares', () => {
    const r = calcularJerarquiaPlantel([
      c('d-1', 'cg-1', 'ADJUNTO'),
      c('d-2', 'cg-2', 'JTP'),
    ]);
    expect(r.profesores.map(p => p.cargo)).not.toContain('JTP');
  });

  it('T15: auxiliares array no contiene cargos de profesores', () => {
    const r = calcularJerarquiaPlantel([
      c('d-1', 'cg-1', 'ADJUNTO'),
      c('d-2', 'cg-2', 'JTP'),
    ]);
    expect(r.auxiliares.map(a => a.cargo)).not.toContain('ADJUNTO');
  });

  // ── T16-T20: variantes de clasificación ─────────────────────────────────────

  it('T16: ADJUNTO → Profesor', () => {
    const r = calcularJerarquiaPlantel([c('d-1', 'cg-1', 'ADJUNTO')]);
    expect(r.totalProfesores).toBe(1);
  });

  it('T17: ASOCIADO → Profesor', () => {
    const r = calcularJerarquiaPlantel([c('d-1', 'cg-1', 'ASOCIADO')]);
    expect(r.totalProfesores).toBe(1);
  });

  it('T18: AYUDANTE NO GRADUADO → Auxiliar', () => {
    const r = calcularJerarquiaPlantel([c('d-1', 'cg-1', 'AYUDANTE NO GRADUADO')]);
    expect(r.totalAuxiliares).toBe(1);
  });

  it('T19: JEFE DE TRABAJOS PRÁCTICOS → Auxiliar', () => {
    const r = calcularJerarquiaPlantel([c('d-1', 'cg-1', 'JEFE DE TRABAJOS PRÁCTICOS')]);
    expect(r.totalAuxiliares).toBe(1);
  });

  it('T20: JEFE DE TRABAJOS PRACTICOS (sin acento) → Auxiliar', () => {
    const r = calcularJerarquiaPlantel([c('d-1', 'cg-1', 'JEFE DE TRABAJOS PRACTICOS')]);
    expect(r.totalAuxiliares).toBe(1);
  });

  // ── T21-T25: normalización ───────────────────────────────────────────────────

  it('T21: nombre en minúsculas → clasificado igual que mayúsculas', () => {
    const r = calcularJerarquiaPlantel([c('d-1', 'cg-1', 'profesor titular')]);
    expect(r.totalProfesores).toBe(1);
  });

  it('T22: nombre con espacios extra → clasificado correctamente', () => {
    const r = calcularJerarquiaPlantel([c('d-1', 'cg-1', '  jtp  ')]);
    expect(r.totalAuxiliares).toBe(1);
  });

  it('T23: mixtura minúsculas/mayúsculas → clasificado', () => {
    const r = calcularJerarquiaPlantel([c('d-1', 'cg-1', 'Adjunto')]);
    expect(r.totalProfesores).toBe(1);
  });

  it('T24: OTROS en minúsculas → otros=1', () => {
    const r = calcularJerarquiaPlantel([c('d-1', 'cg-1', 'otros')]);
    expect(r.otros).toBe(1);
    expect(r.totalAuxiliares).toBe(0);
  });

  it('T25: cargo vacío → otros=1', () => {
    const r = calcularJerarquiaPlantel([c('d-1', 'cg-1', '')]);
    expect(r.otros).toBe(1);
  });

  // ── T26-T30: estructura arrays profesores/auxiliares ─────────────────────────

  it('T26: profesores array tiene cargo y cargos', () => {
    const r = calcularJerarquiaPlantel([c('d-1', 'cg-1', 'ADJUNTO')]);
    expect(r.profesores[0]).toHaveProperty('cargo');
    expect(r.profesores[0]).toHaveProperty('cargos');
  });

  it('T27: auxiliares array tiene cargo y cargos', () => {
    const r = calcularJerarquiaPlantel([c('d-1', 'cg-1', 'JTP')]);
    expect(r.auxiliares[0]).toHaveProperty('cargo');
    expect(r.auxiliares[0]).toHaveProperty('cargos');
  });

  it('T28: 2 cargos Prof distintos → array tiene 2 entradas', () => {
    const r = calcularJerarquiaPlantel([
      c('d-1', 'cg-1', 'ADJUNTO'),
      c('d-2', 'cg-2', 'TITULAR'),
    ]);
    expect(r.profesores).toHaveLength(2);
  });

  it('T29: mismo cargo compartido por 2 docentes → 1 entrada con cargos=2', () => {
    const r = calcularJerarquiaPlantel([
      c('d-1', 'cg-1', 'ADJUNTO'),
      c('d-2', 'cg-2', 'ADJUNTO'),
    ]);
    expect(r.profesores).toHaveLength(1);
    expect(r.profesores[0].cargo).toBe('ADJUNTO');
    expect(r.profesores[0].cargos).toBe(2);
  });

  it('T30: profesores sorted desc por cargos', () => {
    const r = calcularJerarquiaPlantel([
      c('d-1', 'cg-1', 'ADJUNTO'),
      c('d-2', 'cg-2', 'TITULAR'),
      c('d-3', 'cg-3', 'TITULAR'),
    ]);
    expect(r.profesores[0].cargo).toBe('TITULAR');
    expect(r.profesores[0].cargos).toBe(2);
    expect(r.profesores[1].cargo).toBe('ADJUNTO');
  });

  // ── T31-T34: ejemplo funcional (Pérez/López/Díaz/García) ─────────────────────

  it('T31: ejemplo funcional — 16 vinculaciones → 6 pares únicos (P=4, A=2)', () => {
    // Pérez: TITULAR en M1-M4 con mismo cargoId → 1 cargo (P)
    // López: ADJUNTO en M1,M5 (cg-adj) + JTP en M3,M6 (cg-jtp) → 2 cargos (1P+1A)
    // Díaz:  ADJUNTO en M2,M5 (cg-adj2) + TITULAR en M6 (cg-tit2) → 2 cargos (2P)
    // García: JTP en M4 (cg-jtp2) → 1 cargo (A)
    const vincs: CargoParaJerarquia[] = [
      // Pérez
      c('perez', 'cg-tit1', 'PROFESOR TITULAR'), c('perez', 'cg-tit1', 'PROFESOR TITULAR'),
      c('perez', 'cg-tit1', 'PROFESOR TITULAR'), c('perez', 'cg-tit1', 'PROFESOR TITULAR'),
      // López
      c('lopez', 'cg-adj1', 'ADJUNTO'), c('lopez', 'cg-adj1', 'ADJUNTO'),
      c('lopez', 'cg-jtp1', 'JTP'), c('lopez', 'cg-jtp1', 'JTP'),
      // Díaz
      c('diaz', 'cg-adj2', 'ADJUNTO'), c('diaz', 'cg-adj2', 'ADJUNTO'),
      c('diaz', 'cg-tit2', 'TITULAR'), // "TITULAR" sin "PROFESOR" también es P
      // García
      c('garcia', 'cg-jtp2', 'JTP'),
      // extra repeticiones para 16 total
      c('perez', 'cg-tit1', 'PROFESOR TITULAR'), c('lopez', 'cg-adj1', 'ADJUNTO'),
      c('diaz', 'cg-adj2', 'ADJUNTO'), c('garcia', 'cg-jtp2', 'JTP'),
    ];
    const r = calcularJerarquiaPlantel(vincs);
    expect(r.totalProfesores).toBe(4); // perez-tit1, lopez-adj1, diaz-adj2, diaz-tit2
    expect(r.totalAuxiliares).toBe(2); // lopez-jtp1, garcia-jtp2
    expect(r.otros).toBe(0);
  });

  it('T32: ejemplo funcional — totalProfesores+totalAuxiliares = 6', () => {
    const vincs: CargoParaJerarquia[] = [
      c('perez', 'cg-tit1', 'PROFESOR TITULAR'), c('perez', 'cg-tit1', 'PROFESOR TITULAR'),
      c('lopez', 'cg-adj1', 'ADJUNTO'), c('lopez', 'cg-jtp1', 'JTP'),
      c('diaz', 'cg-adj2', 'ADJUNTO'), c('diaz', 'cg-tit2', 'TITULAR'),
      c('garcia', 'cg-jtp2', 'JTP'),
    ];
    const r = calcularJerarquiaPlantel(vincs);
    expect(r.totalProfesores + r.totalAuxiliares).toBe(6);
  });

  it('T33: relación P/A del ejemplo: 4P / 2A = 2.0', () => {
    const vincs: CargoParaJerarquia[] = [
      c('perez', 'cg-tit1', 'PROFESOR TITULAR'),
      c('lopez', 'cg-adj1', 'ADJUNTO'), c('lopez', 'cg-jtp1', 'JTP'),
      c('diaz', 'cg-adj2', 'ADJUNTO'), c('diaz', 'cg-tit2', 'TITULAR'),
      c('garcia', 'cg-jtp2', 'JTP'),
    ];
    const r = calcularJerarquiaPlantel(vincs);
    const ratio = r.totalAuxiliares > 0
      ? Math.round((r.totalProfesores / r.totalAuxiliares) * 10) / 10
      : null;
    expect(ratio).toBe(2.0);
  });

  it('T34: con misma designación por docente/cargo, jerarquiaPlantel JER-04 coincide con IP-08', () => {
    // JER-04: si cada (docenteId, cargoId) tiene solo 1 tipoDesignacion, el resultado es idéntico a JER-01.
    // La divergencia aparece cuando un docente tiene el mismo cargo con distintas designaciones.
    const vincs: CargoParaJerarquia[] = [
      c('d-1', 'cg-1', 'ADJUNTO'),
      c('d-2', 'cg-2', 'JTP'),
      c('d-1', 'cg-3', 'TITULAR'),
    ];
    const r = calcularJerarquiaPlantel(vincs);
    // 2 profesores (d-1/cg-1=ADJUNTO, d-1/cg-3=TITULAR), 1 auxiliar (d-2/cg-2=JTP)
    expect(r.totalProfesores).toBe(2);
    expect(r.totalAuxiliares).toBe(1);
  });
});

// ── MOD-AUT-CP-JER-04: nueva deduplicación (docenteId, cargoId, tipoDesignacion) ──

describe('calcularJerarquiaPlantel (MOD-AUT-CP-JER-04)', () => {

  // JER04-T01: 1 docente, 1 cargo, 1 designación → 1 cargo
  it('JER04-T01: 1 docente, 1 cargo, 1 designación → 1 cargo contabilizado', () => {
    const r = calcularJerarquiaPlantel([c('d-1', 'cg-1', 'PROFESOR ADJUNTO', 'REGULAR RENTADO')]);
    expect(r.totalProfesores).toBe(1);
  });

  // JER04-T02: 1 docente, varias materias, mismo cargo Y misma designación → 1 cargo (dedup)
  it('JER04-T02: 1 docente, 3 materias, mismo cargo y misma designación → 1 cargo (dedup)', () => {
    const r = calcularJerarquiaPlantel([
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'REGULAR RENTADO'),
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'REGULAR RENTADO'),
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'REGULAR RENTADO'),
    ]);
    expect(r.totalProfesores).toBe(1);
    expect(r.profesores[0].cargos).toBe(1);
  });

  // JER04-T03: 1 docente, mismo cargo, 2 designaciones distintas → 2 cargos
  it('JER04-T03: 1 docente, mismo cargoId, 2 designaciones → 2 cargos contabilizados', () => {
    const r = calcularJerarquiaPlantel([
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'REGULAR AD HONOREM'),
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'CONTRATADO'),
    ]);
    expect(r.totalProfesores).toBe(2);
    expect(r.profesores[0].cargos).toBe(2);
  });

  // JER04-T04: 1 docente, mismo cargo, 5 designaciones → 5 cargos
  it('JER04-T04: 1 docente, mismo cargoId, 5 designaciones → 5 cargos', () => {
    const r = calcularJerarquiaPlantel([
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'REGULAR RENTADO'),
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'REGULAR AD HONOREM'),
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'INTERINO RENTADO'),
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'INTERINO AD HONOREM'),
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'CONTRATADO'),
    ]);
    expect(r.totalProfesores).toBe(5);
  });

  // JER04-T05: 1 docente, 2 cargos diferentes, misma designación → 2 cargos
  it('JER04-T05: 1 docente, 2 cargos distintos, misma designación → 2 cargos', () => {
    const r = calcularJerarquiaPlantel([
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'REGULAR RENTADO'),
      c('d-1', 'cg-tit', 'PROFESOR TITULAR', 'REGULAR RENTADO'),
    ]);
    expect(r.totalProfesores).toBe(2);
  });

  // JER04-T06: 1 docente, 2 cargos, 2 designaciones por cargo → 4 cargos
  it('JER04-T06: 1 docente, 2 cargos × 2 designaciones → 4 cargos', () => {
    const r = calcularJerarquiaPlantel([
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'REGULAR RENTADO'),
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'CONTRATADO'),
      c('d-1', 'cg-tit', 'PROFESOR TITULAR', 'REGULAR RENTADO'),
      c('d-1', 'cg-tit', 'PROFESOR TITULAR', 'INTERINO RENTADO'),
    ]);
    expect(r.totalProfesores).toBe(4);
  });

  // JER04-T07: 2 docentes, mismo cargo, misma designación → 2 cargos
  it('JER04-T07: 2 docentes, mismo cargoId y designación → 2 cargos (docenteIds distintos)', () => {
    const r = calcularJerarquiaPlantel([
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'REGULAR RENTADO'),
      c('d-2', 'cg-adj', 'PROFESOR ADJUNTO', 'REGULAR RENTADO'),
    ]);
    expect(r.totalProfesores).toBe(2);
    expect(r.profesores[0].cargos).toBe(2);
  });

  // JER04-T08: combinaciones repetidas en varias materias no incrementan el resultado
  it('JER04-T08: triples repetidos en varias materias no incrementan el resultado', () => {
    const r = calcularJerarquiaPlantel([
      c('d-1', 'cg-1', 'PROFESOR ADJUNTO', 'REGULAR AD HONOREM'),
      c('d-1', 'cg-1', 'PROFESOR ADJUNTO', 'REGULAR AD HONOREM'),  // misma triple
      c('d-1', 'cg-1', 'PROFESOR ADJUNTO', 'REGULAR AD HONOREM'),  // misma triple
      c('d-2', 'cg-2', 'JTP',              'INTERINO RENTADO'),
      c('d-2', 'cg-2', 'JTP',              'INTERINO RENTADO'),    // misma triple
    ]);
    expect(r.totalProfesores).toBe(1);
    expect(r.totalAuxiliares).toBe(1);
  });

  // JER04-T13: universo vacío → todos ceros
  it('JER04-T13: universo vacío → todos ceros y arrays vacíos', () => {
    const r = calcularJerarquiaPlantel([]);
    expect(r.totalProfesores).toBe(0);
    expect(r.totalAuxiliares).toBe(0);
    expect(r.otros).toBe(0);
    expect(r.profesores).toHaveLength(0);
    expect(r.auxiliares).toHaveLength(0);
  });

  // JER04-T14: designación "desconocida" — el triple se cuenta, cargo clasificado por nombre de cargo
  it('JER04-T14: designación desconocida → cargo clasificado por cargo.nombre, triple contado', () => {
    const r = calcularJerarquiaPlantel([
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'DESIGNACION DESCONOCIDA'),
    ]);
    expect(r.totalProfesores).toBe(1);
    expect(r.totalAuxiliares).toBe(0);
  });

  // JER04-T15: dos combinaciones con distinta designación, una conocida y una desconocida
  it('JER04-T15: mismo docente/cargo con designación conocida y desconocida → 2 cargos distintos', () => {
    const r = calcularJerarquiaPlantel([
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'REGULAR RENTADO'),
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'DESIGNACION DESCONOCIDA'),
    ]);
    expect(r.totalProfesores).toBe(2);
  });

  // JER04-T16: caso completo PROFE NUEVO (Adjunto=2, Titular=2, totalProfesores=4)
  it('JER04-T16: PROFE NUEVO — Adj×RAH + Adj×C + Tit×RR + Tit×IR → Adj=2, Tit=2, totalP=4', () => {
    const vincs: CargoParaJerarquia[] = [
      c('profe-nuevo', 'cg-adj', 'PROFESOR ADJUNTO', 'REGULAR AD HONOREM'),  // ANALISIS NUMERICO
      c('profe-nuevo', 'cg-adj', 'PROFESOR ADJUNTO', 'CONTRATADO'),           // MATEMATICA I
      c('profe-nuevo', 'cg-tit', 'PROFESOR TITULAR', 'REGULAR RENTADO'),      // ECONOMIA GENERAL
      c('profe-nuevo', 'cg-tit', 'PROFESOR TITULAR', 'INTERINO RENTADO'),     // ELECTROTECNIA
    ];
    const r = calcularJerarquiaPlantel(vincs);
    expect(r.totalProfesores).toBe(4);
    expect(r.totalAuxiliares).toBe(0);
    const adj  = r.profesores.find(p => p.cargo === 'PROFESOR ADJUNTO');
    const tit  = r.profesores.find(p => p.cargo === 'PROFESOR TITULAR');
    expect(adj?.cargos).toBe(2);
    expect(tit?.cargos).toBe(2);
  });

  // JER04-T17: auxiliar con mismo cargo y distintas designaciones → cargos únicos
  it('JER04-T17: auxiliar JTP con 2 designaciones → 2 cargos auxiliares', () => {
    const r = calcularJerarquiaPlantel([
      c('d-1', 'cg-jtp', 'JTP', 'REGULAR RENTADO'),
      c('d-1', 'cg-jtp', 'JTP', 'CONTRATADO'),
    ]);
    expect(r.totalAuxiliares).toBe(2);
    expect(r.totalProfesores).toBe(0);
    expect(r.auxiliares[0].cargos).toBe(2);
  });

  // JER04-T18: P/A con docentes que poseen múltiples designaciones en el mismo cargo
  it('JER04-T18: P/A refleja nuevas combinaciones únicas cuando hay múltiples designaciones', () => {
    // 1 Prof con 2 designaciones en mismo cargo → 2P; 1 Aux con 1 designación → 1A; ratio=2
    const r = calcularJerarquiaPlantel([
      c('d-prof', 'cg-adj', 'PROFESOR ADJUNTO', 'REGULAR RENTADO'),
      c('d-prof', 'cg-adj', 'PROFESOR ADJUNTO', 'CONTRATADO'),
      c('d-aux',  'cg-jtp', 'JTP',              'REGULAR RENTADO'),
    ]);
    expect(r.totalProfesores).toBe(2);
    expect(r.totalAuxiliares).toBe(1);
    const ratio = r.totalAuxiliares > 0
      ? Math.round((r.totalProfesores / r.totalAuxiliares) * 10) / 10
      : null;
    expect(ratio).toBe(2.0);
  });

  // JER04-T19: ausencia de auxiliares — sin NaN ni Infinity
  it('JER04-T19: sin auxiliares — totalAuxiliares=0, sin NaN ni Infinity en ratio externo', () => {
    const r = calcularJerarquiaPlantel([
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'REGULAR RENTADO'),
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'CONTRATADO'),
    ]);
    expect(r.totalAuxiliares).toBe(0);
    expect(r.totalProfesores).toBe(2);
    // El cálculo de ratio es responsabilidad del llamador (no de la utility)
    const ratio = r.totalAuxiliares === 0 ? null : r.totalProfesores / r.totalAuxiliares;
    expect(ratio).toBeNull();
  });

  // JER04-T20: independencia del orden de las vinculaciones
  it('JER04-T20: el resultado no depende del orden de las vinculaciones', () => {
    const orden1: CargoParaJerarquia[] = [
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'REGULAR RENTADO'),
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'CONTRATADO'),
      c('d-2', 'cg-tit', 'PROFESOR TITULAR', 'INTERINO RENTADO'),
      c('d-3', 'cg-jtp', 'JTP',              'REGULAR AD HONOREM'),
    ];
    const orden2: CargoParaJerarquia[] = [
      c('d-3', 'cg-jtp', 'JTP',              'REGULAR AD HONOREM'),
      c('d-2', 'cg-tit', 'PROFESOR TITULAR', 'INTERINO RENTADO'),
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'CONTRATADO'),
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'REGULAR RENTADO'),
    ];
    const r1 = calcularJerarquiaPlantel(orden1);
    const r2 = calcularJerarquiaPlantel(orden2);
    expect(r1.totalProfesores).toBe(r2.totalProfesores);
    expect(r1.totalAuxiliares).toBe(r2.totalAuxiliares);
    expect(r1.otros).toBe(r2.otros);
  });

  // JER04-T21: normalización case/trim en tipoDesignacion
  it('JER04-T21: mismo (docente, cargo, desig) con distinta capitalización → 1 cargo (normalizado)', () => {
    const r = calcularJerarquiaPlantel([
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'regular rentado'),
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', 'REGULAR RENTADO'),
      c('d-1', 'cg-adj', 'PROFESOR ADJUNTO', '  Regular Rentado  '),
    ]);
    expect(r.totalProfesores).toBe(1);
  });

});
