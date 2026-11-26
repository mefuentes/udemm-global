import { calcularSemaforoPlantel } from './semaforo-plantel.utils';
import type { FilaDocenteMateria } from './tablero-carrera.dto';

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeFilas(
  items: Array<{ completitudFichaDocente: number; fichaIncompleta: boolean }>,
): FilaDocenteMateria[] {
  return items.map((it, i) => ({
    docenteId: `d-${i + 1}`,
    nombreDocente: `Docente ${i + 1}`,
    materiasVinculadas: 1,
    horasDocencia: 10,
    tieneHorasIncompletas: false,
    horasGestion: 0,
    horasInvestigacion: 0,
    horasVinculacion: 0,
    dedicacion: 10,
    alertas: {
      altaTope: false,
      altaSinActividad: false,
      mediaSobreasignado: false,
      informativaBajaDedicacion: false,
      bajaDedicacionIncierta: false,
      fichaIncompleta: it.fichaIncompleta,
    },
    completitudFichaDocente: it.completitudFichaDocente,
    estadoFichaDocente: it.completitudFichaDocente <= 50 ? 'ROJO'
      : it.completitudFichaDocente <= 75 ? 'AMARILLO'
      : 'VERDE',
  }));
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('calcularSemaforoPlantel', () => {
  // T01: universe undefined → NO_DETERMINABLE
  it('T01: undefined filas → NO_DETERMINABLE', () => {
    const r = calcularSemaforoPlantel(undefined, 100);
    expect(r.estado).toBe('NO_DETERMINABLE');
    expect(r.valorMinimo).toBeNull();
    expect(r.porcentajeFichasEnOrden).toBeNull();
  });

  // T02: universe empty → NO_DETERMINABLE
  it('T02: empty filas → NO_DETERMINABLE', () => {
    const r = calcularSemaforoPlantel([], 100);
    expect(r.estado).toBe('NO_DETERMINABLE');
    expect(r.valorMinimo).toBeNull();
    expect(r.porcentajeFichasEnOrden).toBeNull();
  });

  // T03: all fichas En Orden, ip10=100 → EN_ORDEN, valorMinimo=100
  it('T03: 100% fichas En Orden, ip10=100 → EN_ORDEN', () => {
    const filas = makeFilas([
      { completitudFichaDocente: 100, fichaIncompleta: false },
      { completitudFichaDocente: 100, fichaIncompleta: false },
    ]);
    const r = calcularSemaforoPlantel(filas, 100);
    expect(r.estado).toBe('EN_ORDEN');
    expect(r.valorMinimo).toBe(100);
    expect(r.porcentajeFichasEnOrden).toBe(100);
  });

  // T04: 90% fichas En Orden (9/10), ip10=100 → EN_ORDEN, valorMinimo=90
  it('T04: 90% fichas En Orden, ip10=100 → EN_ORDEN', () => {
    const filas = makeFilas([
      ...Array(9).fill({ completitudFichaDocente: 100, fichaIncompleta: false }),
      { completitudFichaDocente: 100, fichaIncompleta: true },
    ]);
    const r = calcularSemaforoPlantel(filas, 100);
    expect(r.estado).toBe('EN_ORDEN');
    expect(r.porcentajeFichasEnOrden).toBe(90);
    expect(r.valorMinimo).toBe(90);
  });

  // T05: 89% fichas En Orden (round(89/100 * 100) ≈ 89), ip10=100 → A_REVISAR
  it('T05: S_plantel=89 (porcentajeFichasEnOrden limita) → A_REVISAR', () => {
    const filas = makeFilas([
      ...Array(89).fill({ completitudFichaDocente: 100, fichaIncompleta: false }),
      ...Array(11).fill({ completitudFichaDocente: 75, fichaIncompleta: false }),
    ]);
    const r = calcularSemaforoPlantel(filas, 100);
    expect(r.estado).toBe('A_REVISAR');
    expect(r.porcentajeFichasEnOrden).toBe(89);
    expect(r.valorMinimo).toBe(89);
  });

  // T06: 100% fichas En Orden, ip10=90 → EN_ORDEN, valorMinimo=90
  it('T06: 100% fichas En Orden, ip10=90 → EN_ORDEN', () => {
    const filas = makeFilas([{ completitudFichaDocente: 100, fichaIncompleta: false }]);
    const r = calcularSemaforoPlantel(filas, 90);
    expect(r.estado).toBe('EN_ORDEN');
    expect(r.valorMinimo).toBe(90);
  });

  // T07: 100% fichas En Orden, ip10=89 → A_REVISAR (ip10 limita)
  it('T07: 100% fichas En Orden, ip10=89 → A_REVISAR', () => {
    const filas = makeFilas([{ completitudFichaDocente: 100, fichaIncompleta: false }]);
    const r = calcularSemaforoPlantel(filas, 89);
    expect(r.estado).toBe('A_REVISAR');
    expect(r.valorMinimo).toBe(89);
  });

  // T08: 60% fichas En Orden (3/5), ip10=100 → A_REVISAR
  it('T08: 60% fichas En Orden, ip10=100 → A_REVISAR', () => {
    const filas = makeFilas([
      ...Array(3).fill({ completitudFichaDocente: 100, fichaIncompleta: false }),
      ...Array(2).fill({ completitudFichaDocente: 75, fichaIncompleta: false }),
    ]);
    const r = calcularSemaforoPlantel(filas, 100);
    expect(r.estado).toBe('A_REVISAR');
    expect(r.porcentajeFichasEnOrden).toBe(60);
    expect(r.valorMinimo).toBe(60);
  });

  // T09: 59% fichas En Orden, ip10=100 → REQUIERE_ACCION
  it('T09: S_plantel=59 (porcentajeFichasEnOrden limita) → REQUIERE_ACCION', () => {
    const filas = makeFilas([
      ...Array(59).fill({ completitudFichaDocente: 100, fichaIncompleta: false }),
      ...Array(41).fill({ completitudFichaDocente: 75, fichaIncompleta: false }),
    ]);
    const r = calcularSemaforoPlantel(filas, 100);
    expect(r.estado).toBe('REQUIERE_ACCION');
    expect(r.porcentajeFichasEnOrden).toBe(59);
    expect(r.valorMinimo).toBe(59);
  });

  // T10: 100% fichas En Orden, ip10=60 → A_REVISAR (ip10 limita)
  it('T10: 100% fichas En Orden, ip10=60 → A_REVISAR', () => {
    const filas = makeFilas([{ completitudFichaDocente: 100, fichaIncompleta: false }]);
    const r = calcularSemaforoPlantel(filas, 60);
    expect(r.estado).toBe('A_REVISAR');
    expect(r.valorMinimo).toBe(60);
  });

  // T11: 100% fichas En Orden, ip10=59 → REQUIERE_ACCION (ip10 limita)
  it('T11: 100% fichas En Orden, ip10=59 → REQUIERE_ACCION', () => {
    const filas = makeFilas([{ completitudFichaDocente: 100, fichaIncompleta: false }]);
    const r = calcularSemaforoPlantel(filas, 59);
    expect(r.estado).toBe('REQUIERE_ACCION');
    expect(r.valorMinimo).toBe(59);
  });

  // T12: 50% fichas En Orden, ip10=50 → REQUIERE_ACCION
  it('T12: S_plantel=50 → REQUIERE_ACCION', () => {
    const filas = makeFilas([
      { completitudFichaDocente: 100, fichaIncompleta: false },
      { completitudFichaDocente: 100, fichaIncompleta: false },
      { completitudFichaDocente: 75, fichaIncompleta: false },
      { completitudFichaDocente: 75, fichaIncompleta: false },
    ]);
    const r = calcularSemaforoPlantel(filas, 50);
    expect(r.estado).toBe('REQUIERE_ACCION');
    expect(r.porcentajeFichasEnOrden).toBe(50);
    expect(r.valorMinimo).toBe(50);
  });

  // T13: ficha 100% completitud pero fichaIncompleta=true → NO cuenta como En Orden
  it('T13: completitudFichaDocente=100 pero fichaIncompleta=true → no es En Orden', () => {
    const filas = makeFilas([
      { completitudFichaDocente: 100, fichaIncompleta: true },
      { completitudFichaDocente: 100, fichaIncompleta: false },
    ]);
    const r = calcularSemaforoPlantel(filas, 100);
    expect(r.porcentajeFichasEnOrden).toBe(50);
  });

  // T14: completitudFichaDocente=75 (VERDE pero no En Orden) → no cuenta
  it('T14: completitudFichaDocente=75 (VERDE) no es En Orden', () => {
    const filas = makeFilas([
      { completitudFichaDocente: 75, fichaIncompleta: false },
      { completitudFichaDocente: 100, fichaIncompleta: false },
    ]);
    const r = calcularSemaforoPlantel(filas, 100);
    expect(r.porcentajeFichasEnOrden).toBe(50);
  });

  // T15: porcentajeFichasEnOrden y valorMinimo presentes en resultados no-NO_DETERMINABLE
  it('T15: campos no nulos en resultado determinable', () => {
    const filas = makeFilas([{ completitudFichaDocente: 100, fichaIncompleta: false }]);
    const r = calcularSemaforoPlantel(filas, 80);
    expect(r.porcentajeFichasEnOrden).not.toBeNull();
    expect(r.valorMinimo).not.toBeNull();
  });

  // T16: S_plantel = min correctamente cuando fichas en orden < ip10
  it('T16: valorMinimo = porcentajeFichasEnOrden cuando éste < ip10', () => {
    const filas = makeFilas([
      { completitudFichaDocente: 100, fichaIncompleta: false },
      { completitudFichaDocente: 75, fichaIncompleta: false },
    ]);
    const r = calcularSemaforoPlantel(filas, 95);
    expect(r.porcentajeFichasEnOrden).toBe(50);
    expect(r.valorMinimo).toBe(50);
  });

  // T17: S_plantel = min correctamente cuando ip10 < fichas en orden
  it('T17: valorMinimo = ip10 cuando éste < porcentajeFichasEnOrden', () => {
    const filas = makeFilas([{ completitudFichaDocente: 100, fichaIncompleta: false }]);
    const r = calcularSemaforoPlantel(filas, 70);
    expect(r.porcentajeFichasEnOrden).toBe(100);
    expect(r.valorMinimo).toBe(70);
  });

  // T18: redondeo — 1 de 3 docentes En Orden = round(33.33) = 33
  it('T18: redondeo de porcentajeFichasEnOrden (1/3 = 33)', () => {
    const filas = makeFilas([
      { completitudFichaDocente: 100, fichaIncompleta: false },
      { completitudFichaDocente: 75, fichaIncompleta: false },
      { completitudFichaDocente: 50, fichaIncompleta: false },
    ]);
    const r = calcularSemaforoPlantel(filas, 100);
    expect(r.porcentajeFichasEnOrden).toBe(33);
  });

  // T19: redondeo — 2 de 3 docentes En Orden = round(66.67) = 67
  it('T19: redondeo de porcentajeFichasEnOrden (2/3 = 67)', () => {
    const filas = makeFilas([
      { completitudFichaDocente: 100, fichaIncompleta: false },
      { completitudFichaDocente: 100, fichaIncompleta: false },
      { completitudFichaDocente: 75, fichaIncompleta: false },
    ]);
    const r = calcularSemaforoPlantel(filas, 100);
    expect(r.porcentajeFichasEnOrden).toBe(67);
  });

  // T20: 0 fichas En Orden → porcentaje=0, REQUIERE_ACCION
  it('T20: 0 fichas En Orden → REQUIERE_ACCION, porcentaje=0', () => {
    const filas = makeFilas([
      { completitudFichaDocente: 75, fichaIncompleta: false },
      { completitudFichaDocente: 50, fichaIncompleta: false },
    ]);
    const r = calcularSemaforoPlantel(filas, 100);
    expect(r.estado).toBe('REQUIERE_ACCION');
    expect(r.porcentajeFichasEnOrden).toBe(0);
    expect(r.valorMinimo).toBe(0);
  });

  // T21: ip10=0, 100% fichas En Orden → valorMinimo=0, REQUIERE_ACCION
  it('T21: ip10=0, 100% fichas En Orden → REQUIERE_ACCION', () => {
    const filas = makeFilas([{ completitudFichaDocente: 100, fichaIncompleta: false }]);
    const r = calcularSemaforoPlantel(filas, 0);
    expect(r.estado).toBe('REQUIERE_ACCION');
    expect(r.valorMinimo).toBe(0);
  });

  // T22: 1 solo docente En Orden → 100%
  it('T22: 1 docente, 1 En Orden → 100%', () => {
    const filas = makeFilas([{ completitudFichaDocente: 100, fichaIncompleta: false }]);
    const r = calcularSemaforoPlantel(filas, 90);
    expect(r.porcentajeFichasEnOrden).toBe(100);
  });

  // T23: 1 solo docente no En Orden → 0%
  it('T23: 1 docente, 0 En Orden → 0%', () => {
    const filas = makeFilas([{ completitudFichaDocente: 75, fichaIncompleta: false }]);
    const r = calcularSemaforoPlantel(filas, 90);
    expect(r.porcentajeFichasEnOrden).toBe(0);
  });

  // T24: ip10=100, porcentajeFichasEnOrden=100 → valorMinimo=100, EN_ORDEN
  it('T24: ambas métricas en 100 → EN_ORDEN, valorMinimo=100', () => {
    const filas = makeFilas([{ completitudFichaDocente: 100, fichaIncompleta: false }]);
    const r = calcularSemaforoPlantel(filas, 100);
    expect(r.estado).toBe('EN_ORDEN');
    expect(r.valorMinimo).toBe(100);
    expect(r.porcentajeFichasEnOrden).toBe(100);
  });

  // T25: alertas adicionales (no fichaIncompleta) no afectan la clasificación En Orden
  it('T25: alertas de alta/media no afectan la condición En Orden', () => {
    const filas: FilaDocenteMateria[] = [{
      docenteId: 'd-1',
      nombreDocente: 'Docente 1',
      materiasVinculadas: 1,
      horasDocencia: 10,
      tieneHorasIncompletas: false,
      horasGestion: 0,
      horasInvestigacion: 0,
      horasVinculacion: 0,
      dedicacion: 10,
      alertas: {
        altaTope: true,
        altaSinActividad: true,
        mediaSobreasignado: true,
        informativaBajaDedicacion: true,
        bajaDedicacionIncierta: false,
        fichaIncompleta: false,
      },
      completitudFichaDocente: 100,
      estadoFichaDocente: 'VERDE',
    }];
    const r = calcularSemaforoPlantel(filas, 100);
    expect(r.porcentajeFichasEnOrden).toBe(100);
  });

  // T26: estructura completa del resultado
  it('T26: estructura completa del resultado no-NO_DETERMINABLE', () => {
    const filas = makeFilas([{ completitudFichaDocente: 100, fichaIncompleta: false }]);
    const r = calcularSemaforoPlantel(filas, 80);
    expect(r).toMatchObject({
      estado: expect.stringMatching(/^(EN_ORDEN|A_REVISAR|REQUIERE_ACCION|NO_DETERMINABLE)$/),
      valorMinimo: expect.any(Number),
      porcentajeFichasEnOrden: expect.any(Number),
    });
  });
});
