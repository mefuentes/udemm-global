import { calcularDesglosePosgrado, normalizarTipoPosgrado, type DocenteConMaxPosgrado } from './desglose-posgrado.utils';

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Docente con un único registro de posgrado del tipo indicado. */
function doc(tipo: string): DocenteConMaxPosgrado {
  return { tituloPosgrado: JSON.stringify([{ id: 'p-1', denominacion: tipo, tipo, tipoId: 't-1', anio: '2024', institucion: 'UDEMM' }]) };
}

/** Docente con múltiples registros de posgrado. */
function docMulti(tipos: string[]): DocenteConMaxPosgrado {
  return {
    tituloPosgrado: JSON.stringify(
      tipos.map((tipo, i) => ({ id: `p-${i}`, denominacion: tipo, tipo, tipoId: `t-${i}`, anio: '2024', institucion: 'UDEMM' })),
    ),
  };
}

/** Docente sin posgrado. */
function docSinPosgrado(): DocenteConMaxPosgrado {
  return { tituloPosgrado: null };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('calcularDesglosePosgrado', () => {

  // ── MOD-AUT-CP-POS-02 (estructura real: tituloPosgrado JSON) ──────────────

  // T01: INDUSTRIAL PROFE — Doctorado + Especialización → clasificar como Doctorado
  it('T01: docente con Doctorado y Especialización → D=1', () => {
    const r = calcularDesglosePosgrado([docMulti(['DOCTORADO', 'ESPECIALIZACION'])]);
    expect(r).toEqual({ doctorado: 1, maestria: 0, especializacion: 0 });
  });

  // T02: NUEVO PROFE — Especialización + Maestría → clasificar como Maestría
  it('T02: docente con Maestría y Especialización → M=1', () => {
    const r = calcularDesglosePosgrado([docMulti(['ESPECIALIZACION', 'MAESTRIA'])]);
    expect(r).toEqual({ doctorado: 0, maestria: 1, especializacion: 0 });
  });

  // T03: escenario funcional obligatorio — ambos docentes de prueba
  it('T03: INDUSTRIAL PROFE(D+E) + NUEVO PROFE(E+M) → D=1, M=1, E=0, P=2', () => {
    const docentes: DocenteConMaxPosgrado[] = [
      docMulti(['DOCTORADO', 'ESPECIALIZACION']),    // INDUSTRIAL PROFE
      docMulti(['ESPECIALIZACION', 'MAESTRIA']),     // NUEVO PROFE
    ];
    const r = calcularDesglosePosgrado(docentes);
    expect(r.doctorado).toBe(1);
    expect(r.maestria).toBe(1);
    expect(r.especializacion).toBe(0);
    expect(r.doctorado + r.maestria + r.especializacion).toBe(2);
  });

  // T04: 100% para universo de dos docentes con posgrado
  it('T04: P = D + M + E = 2 sobre universo de 2 docentes → invariante 100%', () => {
    const r = calcularDesglosePosgrado([
      docMulti(['DOCTORADO', 'ESPECIALIZACION']),
      docMulti(['ESPECIALIZACION', 'MAESTRIA']),
    ]);
    expect(r.doctorado + r.maestria + r.especializacion).toBe(2);
  });

  // T05: docente sin tituloGrado pero con Doctorado → contabilizar en D
  it('T05: docente sin títulos de grado y con Doctorado → D=1', () => {
    // La clasificación usa tituloPosgrado (JSON), no tituloGrado
    const r = calcularDesglosePosgrado([doc('DOCTORADO')]);
    expect(r.doctorado).toBe(1);
  });

  // T06: docente sin tituloGrado pero con Maestría → contabilizar en M
  it('T06: docente sin títulos de grado y con Maestría → M=1', () => {
    const r = calcularDesglosePosgrado([doc('MAESTRIA')]);
    expect(r.maestria).toBe(1);
  });

  // T07: denominacion="ESPEC", tipo="ESPECIALIZACION" → clasificar por tipo
  it('T07: denominacion="ESPEC" con tipo="ESPECIALIZACION" → E=1', () => {
    const docente: DocenteConMaxPosgrado = {
      tituloPosgrado: JSON.stringify([{ id: 'p-1', denominacion: 'ESPEC', tipo: 'ESPECIALIZACION', tipoId: 't-e', anio: '2024', institucion: 'UDEMM' }]),
    };
    const r = calcularDesglosePosgrado([docente]);
    expect(r.especializacion).toBe(1);
  });

  // T09: docente sin posgrados → no contabilizar
  it('T09: docente con tituloPosgrado null → no contabilizar', () => {
    const r = calcularDesglosePosgrado([docSinPosgrado()]);
    expect(r).toEqual({ doctorado: 0, maestria: 0, especializacion: 0 });
  });

  // T10: Especialización como máximo nivel → E=1
  it('T10: docente con Especialización como máximo nivel → E=1', () => {
    const r = calcularDesglosePosgrado([doc('ESPECIALIZACION')]);
    expect(r.especializacion).toBe(1);
    expect(r.doctorado).toBe(0);
    expect(r.maestria).toBe(0);
  });

  // T11: invariante P = D + M + E
  it('T11: invariante P = D + M + E', () => {
    const docentes: DocenteConMaxPosgrado[] = [
      doc('DOCTORADO'),
      doc('MAESTRIA'),
      docMulti(['ESPECIALIZACION', 'MAESTRIA']),    // máx = MAESTRIA
      docSinPosgrado(),
    ];
    const r = calcularDesglosePosgrado(docentes);
    expect(r.doctorado + r.maestria + r.especializacion).toBe(3);
  });

  // ── Estructura del clasificador ───────────────────────────────────────────

  // T12: clasificador lee el campo `tipo` del JSON (no `denominacion`)
  it('T12: clasificador usa campo tipo del JSON, no denominacion', () => {
    const docente: DocenteConMaxPosgrado = {
      tituloPosgrado: JSON.stringify([{ id: 'p-1', denominacion: 'ESPEC TITULO LIBRE', tipo: 'DOCTORADO', tipoId: 't-d', anio: '2025', institucion: 'UDEMM' }]),
    };
    const r = calcularDesglosePosgrado([docente]);
    expect(r.doctorado).toBe(1);
    expect(r.especializacion).toBe(0);
  });

  // T14: JSON vacío [] → no contabilizar
  it('T14: tituloPosgrado con array vacío → no contabilizar', () => {
    const docente: DocenteConMaxPosgrado = { tituloPosgrado: '[]' };
    const r = calcularDesglosePosgrado([docente]);
    expect(r).toEqual({ doctorado: 0, maestria: 0, especializacion: 0 });
  });

  // T16: ausencia de títulos de grado no impide el conteo de posgrados
  it('T16: conteo de posgrado independiente de tituloGrado', () => {
    // El clasificador sólo recibe tituloPosgrado; tituloGrado no es parte de DocenteConMaxPosgrado
    const docente: DocenteConMaxPosgrado = {
      tituloPosgrado: JSON.stringify([{ id: 'p-1', denominacion: 'Maestría en Sistemas', tipo: 'MAESTRIA', tipoId: 't-m', anio: '2025', institucion: 'UDEMM' }]),
    };
    const r = calcularDesglosePosgrado([docente]);
    expect(r.maestria).toBe(1);
  });

  // ── Tests de jerarquía y casos de borde ───────────────────────────────────

  it('T-B01: docente con solo DOCTORADO → D=1', () => {
    const r = calcularDesglosePosgrado([doc('DOCTORADO')]);
    expect(r).toEqual({ doctorado: 1, maestria: 0, especializacion: 0 });
  });

  it('T-B02: docente con solo MAESTRIA → M=1', () => {
    const r = calcularDesglosePosgrado([doc('MAESTRIA')]);
    expect(r).toEqual({ doctorado: 0, maestria: 1, especializacion: 0 });
  });

  it('T-B03: Pérez(D) + López(M) + Díaz(E) + García(M) + Sosa(null) → D=1, M=2, E=1, P=4', () => {
    const docentes: DocenteConMaxPosgrado[] = [
      doc('DOCTORADO'),       // Pérez
      doc('MAESTRIA'),        // López
      doc('ESPECIALIZACION'), // Díaz
      doc('MAESTRIA'),        // García
      docSinPosgrado(),       // Sosa
    ];
    const r = calcularDesglosePosgrado(docentes);
    expect(r.doctorado).toBe(1);
    expect(r.maestria).toBe(2);
    expect(r.especializacion).toBe(1);
    expect(r.doctorado + r.maestria + r.especializacion).toBe(4);
  });

  it('T-B04: universo vacío → D=0, M=0, E=0', () => {
    const r = calcularDesglosePosgrado([]);
    expect(r).toEqual({ doctorado: 0, maestria: 0, especializacion: 0 });
  });

  it('T-B05: tipo desconocido (POSTDOCTORADO) → no contabilizar', () => {
    const r = calcularDesglosePosgrado([doc('POSTDOCTORADO'), doc('OTRO')]);
    expect(r).toEqual({ doctorado: 0, maestria: 0, especializacion: 0 });
  });

  it('T-B06: D + M + E <= totalDocentes elegibles', () => {
    const docentes: DocenteConMaxPosgrado[] = [
      doc('DOCTORADO'),
      docSinPosgrado(),
      doc('MAESTRIA'),
    ];
    const r = calcularDesglosePosgrado(docentes);
    expect(r.doctorado + r.maestria + r.especializacion).toBeLessThanOrEqual(docentes.length);
  });

  it('T-B07: JSON malformado → no contabilizar, no lanzar excepción', () => {
    const docente: DocenteConMaxPosgrado = { tituloPosgrado: 'NO_ES_JSON' };
    expect(() => calcularDesglosePosgrado([docente])).not.toThrow();
    const r = calcularDesglosePosgrado([docente]);
    expect(r).toEqual({ doctorado: 0, maestria: 0, especializacion: 0 });
  });

  it('T-B08: tipo en minúsculas → toUpperCase normaliza correctamente', () => {
    const docente: DocenteConMaxPosgrado = {
      tituloPosgrado: JSON.stringify([{ id: 'p-1', denominacion: 'x', tipo: 'doctorado', tipoId: 't-d', anio: '2025', institucion: 'UDEMM' }]),
    };
    const r = calcularDesglosePosgrado([docente]);
    expect(r.doctorado).toBe(1);
  });

  // ── Cobertura extendida: múltiples títulos por docente ──────────────────────

  it('T-N05: docente con 1D+3M+1E → contado una vez como DOCTORADO (máximo nivel)', () => {
    const r = calcularDesglosePosgrado([
      docMulti(['DOCTORADO', 'MAESTRIA', 'MAESTRIA', 'MAESTRIA', 'ESPECIALIZACION']),
    ]);
    expect(r).toEqual({ doctorado: 1, maestria: 0, especializacion: 0 });
  });

  it('T-N06: docente con 2 MAESTRIA → contado una vez como MAESTRIA', () => {
    const r = calcularDesglosePosgrado([docMulti(['MAESTRIA', 'MAESTRIA'])]);
    expect(r).toEqual({ doctorado: 0, maestria: 1, especializacion: 0 });
  });

  it('T-N07: docente con 2 ESPECIALIZACION → contado una vez como ESPECIALIZACION', () => {
    const r = calcularDesglosePosgrado([docMulti(['ESPECIALIZACION', 'ESPECIALIZACION'])]);
    expect(r).toEqual({ doctorado: 0, maestria: 0, especializacion: 1 });
  });

  it('T-N09: docente con 2 DOCTORADO → contado una vez como DOCTORADO', () => {
    const r = calcularDesglosePosgrado([docMulti(['DOCTORADO', 'DOCTORADO'])]);
    expect(r).toEqual({ doctorado: 1, maestria: 0, especializacion: 0 });
  });

  it('T-N10a: JSON con títulos en orden D,M,E → D=1 (JERARQUIA_POSGRADO determina el máximo)', () => {
    const r = calcularDesglosePosgrado([docMulti(['DOCTORADO', 'MAESTRIA', 'ESPECIALIZACION'])]);
    expect(r).toEqual({ doctorado: 1, maestria: 0, especializacion: 0 });
  });

  it('T-N10b: JSON con títulos en orden E,M,D → D=1 (el orden de los ítems no afecta el máximo)', () => {
    const r = calcularDesglosePosgrado([docMulti(['ESPECIALIZACION', 'MAESTRIA', 'DOCTORADO'])]);
    expect(r).toEqual({ doctorado: 1, maestria: 0, especializacion: 0 });
  });

  it('T-N12: dos docentes con títulos duplicados → cada uno contado una sola vez', () => {
    const r = calcularDesglosePosgrado([
      docMulti(['MAESTRIA', 'MAESTRIA']),
      docMulti(['ESPECIALIZACION', 'ESPECIALIZACION']),
    ]);
    expect(r).toEqual({ doctorado: 0, maestria: 1, especializacion: 1 });
  });

  it('T-N22: título desconocido + MAESTRIA en el mismo docente → contado como MAESTRIA', () => {
    const r = calcularDesglosePosgrado([docMulti(['POSTDOCTORADO', 'MAESTRIA'])]);
    expect(r).toEqual({ doctorado: 0, maestria: 1, especializacion: 0 });
  });

  it('T-N25: 5 docentes con títulos reconocidos → D+M+E=5', () => {
    const r = calcularDesglosePosgrado([
      doc('DOCTORADO'),
      doc('MAESTRIA'),
      doc('ESPECIALIZACION'),
      doc('MAESTRIA'),
      doc('DOCTORADO'),
    ]);
    expect(r.doctorado + r.maestria + r.especializacion).toBe(5);
  });

  it('T-N23: caso complejo 5 docentes con múltiples títulos → D=1, M=2, E=1', () => {
    // Pérez(1D+3M+1E)→DOCTORADO, López(2M)→MAESTRIA, Díaz(2E)→ESPECIALIZACION,
    // García(1M+1E)→MAESTRIA, Sosa(null)→sin posgrado
    const r = calcularDesglosePosgrado([
      docMulti(['DOCTORADO', 'MAESTRIA', 'MAESTRIA', 'MAESTRIA', 'ESPECIALIZACION']),
      docMulti(['MAESTRIA', 'MAESTRIA']),
      docMulti(['ESPECIALIZACION', 'ESPECIALIZACION']),
      docMulti(['MAESTRIA', 'ESPECIALIZACION']),
      docSinPosgrado(),
    ]);
    expect(r).toEqual({ doctorado: 1, maestria: 2, especializacion: 1 });
  });
});

// ── normalizarTipoPosgrado ─────────────────────────────────────────────────────

describe('normalizarTipoPosgrado', () => {

  // T01–T03: Doctorado
  it.each([
    ['DOCTORADO', 'DOCTORADO'],
    ['Doctorado', 'DOCTORADO'],
    ['doctorado', 'DOCTORADO'],
  ])('T01–T03: "%s" → "%s"', (entrada, esperado) => {
    expect(normalizarTipoPosgrado(entrada)).toBe(esperado);
  });

  // T04–T09: Maestría (con y sin tilde)
  it.each([
    ['MAESTRIA',  'MAESTRIA'],
    ['MAESTRÍA',  'MAESTRIA'],
    ['Maestria',  'MAESTRIA'],
    ['Maestría',  'MAESTRIA'],
    ['maestria',  'MAESTRIA'],
    ['maestría',  'MAESTRIA'],
  ])('T04–T09: "%s" → "%s"', (entrada, esperado) => {
    expect(normalizarTipoPosgrado(entrada)).toBe(esperado);
  });

  // T10–T15: Especialización (con y sin tilde)
  it.each([
    ['ESPECIALIZACION',  'ESPECIALIZACION'],
    ['ESPECIALIZACIÓN',  'ESPECIALIZACION'],
    ['Especializacion',  'ESPECIALIZACION'],
    ['Especialización',  'ESPECIALIZACION'],
    ['especializacion',  'ESPECIALIZACION'],
    ['especialización',  'ESPECIALIZACION'],
  ])('T10–T15: "%s" → "%s"', (entrada, esperado) => {
    expect(normalizarTipoPosgrado(entrada)).toBe(esperado);
  });

  // T16–T18: espacios extremos
  it('T16: espacio inicial → se elimina', () => {
    expect(normalizarTipoPosgrado(' MAESTRIA')).toBe('MAESTRIA');
  });

  it('T17: espacio final → se elimina', () => {
    expect(normalizarTipoPosgrado('MAESTRIA ')).toBe('MAESTRIA');
  });

  it('T18: espacios en ambos extremos → se eliminan', () => {
    expect(normalizarTipoPosgrado('  maestría  ')).toBe('MAESTRIA');
  });

  // T19: Unicode descompuesto (NFD) — tilde como carácter separado
  it('T19: valor Unicode descompuesto (NFD) → se normaliza igual que compuesto', () => {
    // 'maestría' con tilde compuesta → NFD → misma salida
    const nfd = 'maestría'; // 'maestría' en NFD
    expect(normalizarTipoPosgrado(nfd)).toBe('MAESTRIA');
  });

  // T20–T24: tipos no-string → cadena vacía
  it.each([
    ['null',      null],
    ['undefined', undefined],
    ['vacío',     ''],
    ['número',    123],
    ['objeto',    {}],
  ])('T20–T24: tipo %s → cadena vacía', (_label, entrada) => {
    expect(normalizarTipoPosgrado(entrada)).toBe('');
  });

  // T25–T27: valores no reconocidos (correcto que no clasifiquen)
  it('T25: tipo desconocido (POSTDOCTORADO) → no normaliza a nivel reconocido', () => {
    expect(normalizarTipoPosgrado('POSTDOCTORADO')).toBe('POSTDOCTORADO');
  });

  it('T26: POSTDOCTORADO no es igual a ningún nivel CONEAU', () => {
    const r = normalizarTipoPosgrado('POSTDOCTORADO');
    expect(r).not.toBe('DOCTORADO');
    expect(r).not.toBe('MAESTRIA');
    expect(r).not.toBe('ESPECIALIZACION');
  });

  it('T27: DIPLOMATURA no es igual a ningún nivel CONEAU', () => {
    const r = normalizarTipoPosgrado('DIPLOMATURA');
    expect(r).not.toBe('DOCTORADO');
    expect(r).not.toBe('MAESTRIA');
    expect(r).not.toBe('ESPECIALIZACION');
  });

});

// ── Integración: calcularDesglosePosgrado con variantes de tilde y espacios ────

describe('calcularDesglosePosgrado — variantes con tildes y espacios (MOD-AUT-CP-POS-04)', () => {

  // T28: múltiples formatos → DOCTORADO prevalece
  it('T28: Doctorado + Maestría + Especialización (tildes, distintos formatos) → D=1, M=0, E=0', () => {
    const r = calcularDesglosePosgrado([
      docMulti(['Doctorado', 'Maestría', 'Especialización']),
    ]);
    expect(r).toEqual({ doctorado: 1, maestria: 0, especializacion: 0 });
  });

  // T29: Maestría con tilde prevalece sobre Especialización
  it('T29: Maestría (tilde) + Especialización (tilde) → D=0, M=1, E=0', () => {
    const r = calcularDesglosePosgrado([
      docMulti(['Maestría', 'Especialización']),
    ]);
    expect(r).toEqual({ doctorado: 0, maestria: 1, especializacion: 0 });
  });

  // T30: dos Maestrías con formatos distintos → contado una vez como MAESTRIA
  it('T30: MAESTRÍA + maestria (formatos distintos) → D=0, M=1, E=0', () => {
    const r = calcularDesglosePosgrado([
      docMulti(['MAESTRÍA', 'maestria']),
    ]);
    expect(r).toEqual({ doctorado: 0, maestria: 1, especializacion: 0 });
  });

  // T31: dos Especializaciones con formatos distintos → contado una vez
  it('T31: ESPECIALIZACIÓN + especializacion (formatos distintos) → D=0, M=0, E=1', () => {
    const r = calcularDesglosePosgrado([
      docMulti(['ESPECIALIZACIÓN', 'especializacion']),
    ]);
    expect(r).toEqual({ doctorado: 0, maestria: 0, especializacion: 1 });
  });

  // T32: tipo desconocido + Maestría con tilde → clasificado como MAESTRIA
  it('T32: POSTDOCTORADO + Maestría (tilde) → D=0, M=1, E=0', () => {
    const r = calcularDesglosePosgrado([
      docMulti(['POSTDOCTORADO', 'Maestría']),
    ]);
    expect(r).toEqual({ doctorado: 0, maestria: 1, especializacion: 0 });
  });

  // T33: valores canónicos sin tilde conservan comportamiento original
  it('T33: valores canónicos D/M/E sin tilde conservan comportamiento', () => {
    const r = calcularDesglosePosgrado([
      doc('DOCTORADO'),
      doc('MAESTRIA'),
      doc('ESPECIALIZACION'),
    ]);
    expect(r).toEqual({ doctorado: 1, maestria: 1, especializacion: 1 });
  });

});
