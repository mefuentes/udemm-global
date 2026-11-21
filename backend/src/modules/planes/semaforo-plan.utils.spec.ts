import { calcularSemaforo } from './semaforo-plan.utils';

describe('calcularSemaforo', () => {
  // ── Bandas de color ──────────────────────────────────────────────────────

  it('SEM-01: completitud 95 y consistencia 92 → EN_ORDEN, valorMinimo 92', () => {
    const r = calcularSemaforo(95, 'CALCULADO', 92, 'CALCULADO');
    expect(r.estado).toBe('EN_ORDEN');
    expect(r.valorMinimo).toBe(92);
  });

  it('SEM-02: completitud 85 y consistencia 96 → A_REVISAR, valorMinimo 85', () => {
    const r = calcularSemaforo(85, 'CALCULADO', 96, 'CALCULADO');
    expect(r.estado).toBe('A_REVISAR');
    expect(r.valorMinimo).toBe(85);
  });

  it('SEM-03: completitud 93 y consistencia 45 → REQUIERE_ACCION, valorMinimo 45', () => {
    const r = calcularSemaforo(93, 'CALCULADO', 45, 'CALCULADO');
    expect(r.estado).toBe('REQUIERE_ACCION');
    expect(r.valorMinimo).toBe(45);
  });

  it('SEM-04: ambos en 100 → EN_ORDEN', () => {
    const r = calcularSemaforo(100, 'CALCULADO', 100, 'CALCULADO');
    expect(r.estado).toBe('EN_ORDEN');
    expect(r.valorMinimo).toBe(100);
  });

  // ── Valores límite (fronteras exactas) ──────────────────────────────────

  it('SEM-05: valorMinimo exacto 90 → EN_ORDEN (límite superior A_REVISAR)', () => {
    const r = calcularSemaforo(90, 'CALCULADO', 100, 'CALCULADO');
    expect(r.estado).toBe('EN_ORDEN');
    expect(r.valorMinimo).toBe(90);
  });

  it('SEM-06: valorMinimo exacto 60 → A_REVISAR (límite superior REQUIERE_ACCION)', () => {
    const r = calcularSemaforo(100, 'CALCULADO', 60, 'CALCULADO');
    expect(r.estado).toBe('A_REVISAR');
    expect(r.valorMinimo).toBe(60);
  });

  it('SEM-07: valorMinimo 59.9 → REQUIERE_ACCION', () => {
    const r = calcularSemaforo(100, 'CALCULADO', 59.9, 'CALCULADO');
    expect(r.estado).toBe('REQUIERE_ACCION');
    expect(r.valorMinimo).toBeCloseTo(59.9);
  });

  it('SEM-08: valorMinimo 89.9 → A_REVISAR', () => {
    const r = calcularSemaforo(89.9, 'CALCULADO', 100, 'CALCULADO');
    expect(r.estado).toBe('A_REVISAR');
    expect(r.valorMinimo).toBeCloseTo(89.9);
  });

  // ── Estados inválidos → NO_DETERMINABLE ─────────────────────────────────

  it('SEM-09: completitud con estado NO_APLICA → NO_DETERMINABLE', () => {
    const r = calcularSemaforo(null, 'NO_APLICA', 85, 'CALCULADO');
    expect(r.estado).toBe('NO_DETERMINABLE');
    expect(r.valorMinimo).toBeNull();
  });

  it('SEM-10: consistencia con estado NO_DETERMINABLE → NO_DETERMINABLE', () => {
    const r = calcularSemaforo(85, 'CALCULADO', null, 'NO_DETERMINABLE');
    expect(r.estado).toBe('NO_DETERMINABLE');
    expect(r.valorMinimo).toBeNull();
  });

  it('SEM-11: valor null con estado válido → NO_DETERMINABLE', () => {
    const r = calcularSemaforo(null, 'CALCULADO', 85, 'CALCULADO');
    expect(r.estado).toBe('NO_DETERMINABLE');
    expect(r.valorMinimo).toBeNull();
  });
});
